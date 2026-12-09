"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ANON_PARTITION = void 0;
exports.sortByPriority = sortByPriority;
exports.bundleItems = bundleItems;
exports.createInAppStore = createInAppStore;
const sha256_1 = require("../sha256");
const storage_1 = require("../storage");
const constants_1 = require("./constants");
const loader_1 = require("./loader");
exports.ANON_PARTITION = 'anon';
const PRIORITY_RANK = { critical: 0, high: 1, normal: 2, low: 3 };
/** Orders items by priority, then by the newest published version first. */
function sortByPriority(items) {
    return items.slice().sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.version - a.version);
}
function bundleItems(bundle) {
    return [...bundle.campaigns, ...bundle.grants];
}
function resourceUrls(item) {
    if (item.control)
        return [];
    const urls = [];
    if (item.content_url)
        urls.push(item.content_url);
    for (const url of item.asset_urls)
        if (url && !urls.includes(url))
            urls.push(url);
    return urls;
}
/** The sha256 a content-addressed URL carries in its file name (64 hex characters), or null: an image without one is never shown. */
function hashInUrl(url) {
    const m = /\/([0-9a-f]{64})(?:\.[A-Za-z0-9]+)?(?:[?#].*)?$/.exec(url);
    return m ? m[1] : null;
}
function createInAppStore(opts) {
    var _a, _b;
    const storage = (0, storage_1.resilientStorage)(opts.storage || (0, storage_1.createMemoryStorage)());
    const ns = 'esp.inapp.' + (0, sha256_1.sha256Hex)(opts.projectKey).slice(0, 12);
    const indexKey = ns + '.index';
    const concurrency = (_a = opts.concurrency) !== null && _a !== void 0 ? _a : constants_1.INAPP_PREFETCH_CONCURRENCY;
    const budget = (_b = opts.budgetBytes) !== null && _b !== void 0 ? _b : constants_1.INAPP_PREFETCH_BUDGET_BYTES;
    let index = { partitions: {}, resources: [] };
    const memory = new Map();
    const verified = new Map();
    // The images whose bytes were hashed against the name of their URL in this run: a cache read hashes once, not at every show.
    const verifiedImages = new Set();
    const resourceKey = (url) => ns + '.res.' + (0, sha256_1.sha256Hex)(url).slice(0, 24);
    const partitionKey = (partition, name) => ns + '.p.' + partition + '.' + name;
    function saveIndex() {
        return __awaiter(this, void 0, void 0, function* () {
            yield storage.set(indexKey, JSON.stringify(index));
        });
    }
    function read(key) {
        return __awaiter(this, void 0, void 0, function* () {
            if (memory.has(key))
                return memory.get(key);
            const value = yield storage.get(key);
            if (value !== null)
                memory.set(key, value);
            return value;
        });
    }
    function dropResource(url) {
        return __awaiter(this, void 0, void 0, function* () {
            const key = resourceKey(url);
            memory.delete(key);
            verified.delete(url);
            verifiedImages.delete(url);
            yield storage.remove(key);
            index.resources = index.resources.filter((k) => k !== key);
        });
    }
    function dropPartition(partition) {
        return __awaiter(this, void 0, void 0, function* () {
            for (const key of index.partitions[partition] || []) {
                memory.delete(key);
                yield storage.remove(key);
            }
            delete index.partitions[partition];
            yield saveIndex();
        });
    }
    function putResource(url, value) {
        return __awaiter(this, void 0, void 0, function* () {
            const key = resourceKey(url);
            memory.set(key, value);
            yield storage.set(key, value);
            if (!index.resources.includes(key))
                index.resources.push(key);
            yield saveIndex();
        });
    }
    const hasResource = (url) => index.resources.includes(resourceKey(url));
    /** Whether the `data:` address holds exactly the bytes whose sha256 the file name of `url` carries. No name hash means no. */
    function imageMatchesName(url, data) {
        const expected = hashInUrl(url);
        if (!expected)
            return 'hash_missing';
        const bytes = (0, loader_1.dataUriBytes)(data);
        return bytes && (0, sha256_1.sha256HexOfBytes)(bytes) === expected ? 'ok' : 'hash_mismatch';
    }
    /** The cached image after its bytes were hashed again (IAM-12.4, like a document); a wrong one is evicted and null comes back. */
    function verifiedImage(url) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!hasResource(url))
                return null;
            const data = yield read(resourceKey(url));
            if (data === null)
                return null;
            if (verifiedImages.has(url))
                return data;
            if (imageMatchesName(url, data) === 'ok') {
                verifiedImages.add(url);
                return data;
            }
            yield dropResource(url);
            yield saveIndex();
            return null;
        });
    }
    function getDocument(item) {
        return __awaiter(this, void 0, void 0, function* () {
            if (item.control || !item.content_url)
                return null;
            const cached = verified.get(item.content_url);
            if (cached && cached.hash === item.content_hash)
                return cached.doc;
            if (!hasResource(item.content_url))
                return null;
            const text = yield read(resourceKey(item.content_url));
            if (text === null)
                return null;
            if ((0, sha256_1.sha256Hex)(text) !== item.content_hash) {
                yield dropResource(item.content_url);
                yield saveIndex();
                return null;
            }
            try {
                const doc = JSON.parse(text);
                verified.set(item.content_url, { hash: item.content_hash, doc });
                return doc;
            }
            catch (_a) {
                yield dropResource(item.content_url);
                yield saveIndex();
                return null;
            }
        });
    }
    function isReady(item) {
        return __awaiter(this, void 0, void 0, function* () {
            if (item.control)
                return true;
            if (!item.content_url)
                return false;
            if ((yield getDocument(item)) === null)
                return false;
            for (const url of item.asset_urls)
                if (url && (yield verifiedImage(url)) === null)
                    return false;
            return true;
        });
    }
    const store = {
        init() {
            return __awaiter(this, void 0, void 0, function* () {
                const raw = yield storage.get(indexKey);
                if (!raw)
                    return;
                try {
                    // Added to what this run already holds: another page may have written since, and an erase must find everything.
                    const parsed = JSON.parse(raw);
                    for (const [partition, keys] of Object.entries(parsed.partitions || {}))
                        index.partitions[partition] = Array.from(new Set([...(index.partitions[partition] || []), ...keys]));
                    index.resources = Array.from(new Set([...index.resources, ...(parsed.resources || [])]));
                }
                catch (_a) {
                    /* a damaged index names nothing */
                }
            });
        },
        partitionOf: (externalId) => (externalId ? 'u' + (0, sha256_1.sha256Hex)(externalId).slice(0, 16) : exports.ANON_PARTITION),
        scoped(partition) {
            const register = (key) => __awaiter(this, void 0, void 0, function* () {
                const list = index.partitions[partition] || (index.partitions[partition] = []);
                if (!list.includes(key)) {
                    list.push(key);
                    yield saveIndex();
                }
            });
            return {
                get(name) {
                    return __awaiter(this, void 0, void 0, function* () {
                        return read(partitionKey(partition, name));
                    });
                },
                set(name, value) {
                    return __awaiter(this, void 0, void 0, function* () {
                        const key = partitionKey(partition, name);
                        memory.set(key, value);
                        yield storage.set(key, value);
                        yield register(key);
                    });
                },
                remove(name) {
                    return __awaiter(this, void 0, void 0, function* () {
                        const key = partitionKey(partition, name);
                        memory.delete(key);
                        yield storage.remove(key);
                    });
                },
            };
        },
        restore(partition) {
            return __awaiter(this, void 0, void 0, function* () {
                const raw = yield read(partitionKey(partition, 'bundle'));
                if (!raw)
                    return null;
                let cached;
                try {
                    cached = JSON.parse(raw);
                }
                catch (_a) {
                    return null;
                }
                if (!cached || !cached.bundle || !Array.isArray(cached.bundle.campaigns))
                    return null;
                for (const item of bundleItems(cached.bundle)) {
                    if (item.control || !item.content_url || !hasResource(item.content_url))
                        continue;
                    yield getDocument(item);
                }
                return cached;
            });
        },
        saveBundle(partition, etag, bundle) {
            return __awaiter(this, void 0, void 0, function* () {
                const scope = store.scoped(partition);
                const value = { etag, bundle, savedAt: opts.ports.now() };
                yield scope.set('bundle', JSON.stringify(value));
                // Resources are shared by every partition of the project: keep what any cached bundle still names.
                const wanted = new Set();
                for (const item of bundleItems(bundle))
                    for (const url of resourceUrls(item))
                        wanted.add(resourceKey(url));
                for (const other of Object.keys(index.partitions)) {
                    if (other === partition)
                        continue;
                    const rawOther = yield read(partitionKey(other, 'bundle'));
                    if (!rawOther)
                        continue;
                    try {
                        const parsed = JSON.parse(rawOther);
                        for (const item of bundleItems(parsed.bundle))
                            for (const url of resourceUrls(item))
                                wanted.add(resourceKey(url));
                    }
                    catch (_a) {
                        /* a damaged record names nothing */
                    }
                }
                const before = index.resources.length;
                for (const key of index.resources.slice()) {
                    if (wanted.has(key))
                        continue;
                    memory.delete(key);
                    yield storage.remove(key);
                    index.resources = index.resources.filter((k) => k !== key);
                }
                verified.clear();
                verifiedImages.clear();
                if (index.resources.length !== before)
                    yield saveIndex();
            });
        },
        prefetch(items) {
            return __awaiter(this, void 0, void 0, function* () {
                const tasks = [];
                const seen = new Set();
                for (const item of items) {
                    if (item.control)
                        continue;
                    for (const url of resourceUrls(item)) {
                        if (hasResource(url) || seen.has(url))
                            continue;
                        seen.add(url);
                        tasks.push({ url, kind: url === item.content_url ? 'doc' : 'img', item });
                    }
                }
                const report = { downloaded: 0, bytes: 0, incomplete: [] };
                const problems = new Map();
                let cursor = 0;
                function worker() {
                    return __awaiter(this, void 0, void 0, function* () {
                        for (;;) {
                            if (report.bytes >= budget) {
                                // Nothing more starts; the rest waits for the next sync.
                                while (cursor < tasks.length)
                                    problems.set(tasks[cursor++].item.id, 'budget');
                                return;
                            }
                            const task = tasks[cursor++];
                            if (!task)
                                return;
                            try {
                                if (task.kind === 'doc') {
                                    const loaded = yield opts.loader.loadText(task.url);
                                    if ((0, sha256_1.sha256Hex)(loaded.text) !== task.item.content_hash) {
                                        problems.set(task.item.id, 'hash_mismatch');
                                        continue;
                                    }
                                    if (report.bytes + loaded.bytes > budget) {
                                        problems.set(task.item.id, 'budget');
                                        continue;
                                    }
                                    report.bytes += loaded.bytes;
                                    yield putResource(task.url, loaded.text);
                                }
                                else {
                                    const loaded = yield opts.loader.loadImage(task.url);
                                    const check = imageMatchesName(task.url, loaded.data);
                                    if (check !== 'ok') {
                                        problems.set(task.item.id, check);
                                        continue;
                                    }
                                    if (report.bytes + loaded.bytes > budget) {
                                        problems.set(task.item.id, 'budget');
                                        continue;
                                    }
                                    report.bytes += loaded.bytes;
                                    yield putResource(task.url, loaded.data);
                                    verifiedImages.add(task.url);
                                }
                                report.downloaded += 1;
                            }
                            catch (_a) {
                                problems.set(task.item.id, 'download_failed');
                            }
                        }
                    });
                }
                const workers = [];
                for (let i = 0; i < Math.min(concurrency, tasks.length); i++)
                    workers.push(worker());
                yield Promise.all(workers);
                for (const item of items) {
                    if (problems.has(item.id) && !(yield isReady(item)))
                        report.incomplete.push({ id: item.id, reason: problems.get(item.id) });
                }
                return report;
            });
        },
        getDocument,
        getImage(url) {
            return __awaiter(this, void 0, void 0, function* () {
                if (!hasResource(url))
                    return null;
                const cached = yield verifiedImage(url);
                if (cached !== null)
                    return cached;
                // The cached bytes were not the ones the name promises: they are gone, and the image is fetched once more. A second wrong answer is refused.
                try {
                    const loaded = yield opts.loader.loadImage(url);
                    if (imageMatchesName(url, loaded.data) !== 'ok')
                        return null;
                    yield putResource(url, loaded.data);
                    verifiedImages.add(url);
                    return loaded.data;
                }
                catch (_a) {
                    return null;
                }
            });
        },
        isReady,
        eraseUser(externalId) {
            return __awaiter(this, void 0, void 0, function* () {
                yield dropPartition(store.partitionOf(externalId));
            });
        },
        eraseUsers(keepExternalId) {
            return __awaiter(this, void 0, void 0, function* () {
                yield store.init();
                const keep = keepExternalId ? store.partitionOf(keepExternalId) : exports.ANON_PARTITION;
                for (const partition of Object.keys(index.partitions))
                    if (partition !== exports.ANON_PARTITION && partition !== keep)
                        yield dropPartition(partition);
            });
        },
        eraseAll() {
            return __awaiter(this, void 0, void 0, function* () {
                for (const partition of Object.keys(index.partitions))
                    yield dropPartition(partition);
                for (const key of index.resources.slice()) {
                    memory.delete(key);
                    yield storage.remove(key);
                }
                index.resources = [];
                verified.clear();
                verifiedImages.clear();
                // The index goes too: a wipe leaves no key of the cache behind, not even an empty list.
                yield storage.remove(indexKey);
            });
        },
    };
    return store;
}
