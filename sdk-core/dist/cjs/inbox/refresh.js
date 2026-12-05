"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRefresh = createRefresh;
/** The refusals that no retry fixes: the app has to change something first (INB-20.5). */
const BLOCKED = ['inbox_disabled', 'origin_not_allowed'];
function createRefresh(deps) {
    const { store, feeds } = deps;
    let lastAt = 0;
    let blockedBy = null;
    async function all() {
        const alive = deps.alive();
        store.setStatusAll('loading');
        const jobs = store.feedIds().map((id) => feeds.refresh(id));
        jobs.push(feeds.summary());
        // Every request finishes before the verdict, so a late answer never lands after the status says ready.
        const errors = await Promise.all(jobs.map((job) => job.then(() => null, (e) => e)));
        const counts = store.countFilters();
        if (counts.length)
            await feeds.counts(counts).catch(() => undefined);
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
    }
    return {
        all,
        blocked: () => blockedBy,
        markFresh: (at) => void (lastAt = Math.max(lastAt, at)),
        lastRefreshAt: () => lastAt,
        isVisible: deps.isVisible,
        async refresh() {
            if (blockedBy || !deps.isVisible() || !deps.isLeader())
                return;
            await all();
        },
    };
}
