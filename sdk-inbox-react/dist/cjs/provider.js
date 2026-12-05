"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.InboxProvider = InboxProvider;
exports.useInbox = useInbox;
const jsx_runtime_1 = require("react/jsx-runtime");
const inbox_1 = require("@espresso-notify/core/inbox");
const react_1 = require("react");
const ui_1 = require("./ui");
const webDefaults_1 = require("./webDefaults");
const EMPTY = { feeds: {}, unseen: 0, unread: 0, badge: 0, capped: false, counts: {}, status: 'idle', error: null };
const noopSubscribe = () => () => undefined;
const InboxContext = (0, react_1.createContext)(null);
/** Gives the screens the inbox client and its snapshot. Create it once, high in the tree; everything below reads it with `useInbox`. */
function InboxProvider(props) {
    const { client: external, userId = null, baseUrl, projectKey } = props;
    const ui = (0, ui_1.useUiValue)(props);
    const live = (0, react_1.useRef)(props);
    live.current = props;
    const [owned, setOwned] = (0, react_1.useState)(null);
    // The clients that were given a person. For one that never was, no `userId` may be a session still loading, so it is not a sign out.
    const withPerson = (0, react_1.useRef)(new WeakSet());
    (0, react_1.useEffect)(() => {
        var _a;
        if (external || !baseUrl || !projectKey)
            return undefined;
        const p = live.current;
        const d = p.defaults === false ? {} : p.defaults || (0, webDefaults_1.webDefaults)();
        const made = (0, inbox_1.createInboxClient)({
            baseUrl,
            projectKey,
            // Read through the ref: a new token function on a re-render does not rebuild the client.
            tokenSource: {
                get: async () => (live.current.tokenSource ? live.current.tokenSource.get() : null),
                renew: async () => {
                    const source = live.current.tokenSource;
                    if (!source || !source.renew)
                        throw new Error('identity_token_unavailable');
                    return source.renew();
                },
            },
            user: (_a = live.current.userId) !== null && _a !== void 0 ? _a : null,
            storage: p.storage || d.storage,
            broadcast: p.broadcast || d.broadcast,
            lifecycle: p.lifecycle || d.lifecycle,
            pageSize: p.pageSize,
            badge: p.badge,
            headers: p.headers,
        });
        if (live.current.userId)
            withPerson.current.add(made);
        setOwned(made);
        return () => {
            made.destroy();
            setOwned(null);
        };
    }, [external, baseUrl, projectKey]);
    (0, react_1.useEffect)(() => {
        if (!owned || (!userId && !withPerson.current.has(owned)))
            return;
        if (userId)
            withPerson.current.add(owned);
        owned.setUser(userId);
    }, [owned, userId]);
    const client = external || owned;
    const identified = external ? props.identified !== false : Boolean(userId);
    const [config, setConfig] = (0, react_1.useState)(null);
    (0, react_1.useEffect)(() => {
        setConfig(null);
        if (!client || !identified)
            return undefined;
        let current = true;
        client.getConfig().then((c) => current && setConfig(c), () => current && setConfig(null));
        return () => {
            current = false;
        };
    }, [client, identified]);
    // The first look: the cache shows at once and a refresh brings the numbers. A hint never rejects.
    (0, react_1.useEffect)(() => {
        if (client && identified)
            void client.hint('reopen');
    }, [client, identified]);
    const subscribe = (0, react_1.useMemo)(() => (client ? client.subscribe : noopSubscribe), [client]);
    const read = (0, react_1.useMemo)(() => (client ? client.getSnapshot : () => EMPTY), [client]);
    const snapshot = (0, react_1.useSyncExternalStore)(subscribe, read, () => EMPTY);
    const value = (0, react_1.useMemo)(() => ({ ...snapshot, client, identified, config, badgeMode: props.badge || (config && config.badge) || 'unseen', unavailable: snapshot.error === 'inbox_disabled' }), [snapshot, client, identified, config, props.badge]);
    return ((0, jsx_runtime_1.jsx)(ui_1.InboxUiProvider, { value: ui, children: (0, jsx_runtime_1.jsx)(InboxContext.Provider, { value: value, children: props.children }) }));
}
/** The inbox client and its snapshot. It re-renders once per change of the snapshot. */
function useInbox() {
    const value = (0, react_1.useContext)(InboxContext);
    if (!value)
        throw new Error('useInbox needs an <InboxProvider> above it');
    return value;
}
