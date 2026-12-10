"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.useInboxCounts = useInboxCounts;
const react_1 = require("react");
const provider_1 = require("./provider");
/**
 * The numbers of the tabs, from one `counts` call for all the filters. It asks again when the totals of the bell change (a message arrived,
 * was read or archived). The key of the filters decides, so pass a stable list or a new array each render, both work.
 */
function useInboxCounts(filters) {
    const { client, identified, unavailable, unseen, unread, counts } = (0, provider_1.useInbox)();
    const key = JSON.stringify(filters);
    const stable = (0, react_1.useMemo)(() => JSON.parse(key), [key]);
    const [state, setState] = (0, react_1.useState)({ loading: true, failed: false });
    (0, react_1.useEffect)(() => {
        if (!client || !identified || unavailable || stable.length === 0) {
            setState({ loading: false, failed: false });
            return undefined;
        }
        let current = true;
        client.counts(stable).then(() => current && setState({ loading: false, failed: false }), () => current && setState({ loading: false, failed: true }));
        return () => {
            current = false;
        };
    }, [client, identified, unavailable, stable, unseen, unread]);
    const mine = (0, react_1.useMemo)(() => {
        const out = {};
        for (const f of stable)
            if (counts[f.name])
                out[f.name] = counts[f.name];
        return out;
    }, [counts, stable]);
    return { counts: state.failed ? {} : mine, loading: state.loading, failed: state.failed };
}
