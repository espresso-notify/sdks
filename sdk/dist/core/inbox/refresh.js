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
exports.createRefresh = createRefresh;
/** The refusals that no retry fixes: the app has to change something first (INB-20.5). */
const BLOCKED = ['inbox_disabled', 'origin_not_allowed'];
function createRefresh(deps) {
    const { store, feeds } = deps;
    let lastAt = 0;
    let blockedBy = null;
    function all() {
        return __awaiter(this, void 0, void 0, function* () {
            const alive = deps.alive();
            store.setStatusAll('loading');
            const jobs = store.feedIds().map((id) => feeds.refresh(id));
            jobs.push(feeds.summary());
            // Every request finishes before the verdict, so a late answer never lands after the status says ready.
            const errors = yield Promise.all(jobs.map((job) => job.then(() => null, (e) => e)));
            const counts = store.countFilters();
            if (counts.length)
                yield feeds.counts(counts).catch(() => undefined);
            if (!alive())
                return;
            const err = errors.find((e) => e !== null);
            if (err) {
                blockedBy = BLOCKED.indexOf(err.code) >= 0 ? err.code : null;
                store.setError(err.code);
                throw err;
            }
            blockedBy = null;
            lastAt = deps.ports.now();
            store.setError(null);
            store.setStatusAll('ready');
            if (deps.onFresh)
                deps.onFresh();
        });
    }
    return {
        all,
        blocked: () => blockedBy,
        markFresh: (at) => void (lastAt = Math.max(lastAt, at)),
        lastRefreshAt: () => lastAt,
        isVisible: deps.isVisible,
        refresh() {
            return __awaiter(this, void 0, void 0, function* () {
                if (blockedBy || !deps.isVisible() || !deps.isLeader())
                    return;
                yield all();
            });
        },
    };
}
