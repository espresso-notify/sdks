import { jsx as _jsx } from "react/jsx-runtime";
import { createInboxClient } from '@espresso-notify/core/inbox';
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { InboxUiProvider, useUiValue } from './ui';
import { webDefaults } from './webDefaults';
const EMPTY = { feeds: {}, unseen: 0, unread: 0, badge: 0, capped: false, counts: {}, status: 'idle', error: null };
const noopSubscribe = () => () => undefined;
const InboxContext = createContext(null);
/** Gives the screens the inbox client and its snapshot. Create it once, high in the tree; everything below reads it with `useInbox`. */
export function InboxProvider(props) {
    const { client: external, userId = null, baseUrl, projectKey } = props;
    const ui = useUiValue(props);
    const live = useRef(props);
    live.current = props;
    const [owned, setOwned] = useState(null);
    // The clients that were given a person. For one that never was, no `userId` may be a session still loading, so it is not a sign out.
    const withPerson = useRef(new WeakSet());
    useEffect(() => {
        var _a;
        if (external || !baseUrl || !projectKey)
            return undefined;
        const p = live.current;
        const d = p.defaults === false ? {} : p.defaults || webDefaults();
        const made = createInboxClient({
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
    useEffect(() => {
        if (!owned || (!userId && !withPerson.current.has(owned)))
            return;
        if (userId)
            withPerson.current.add(owned);
        owned.setUser(userId);
    }, [owned, userId]);
    const client = external || owned;
    const identified = external ? props.identified !== false : Boolean(userId);
    const [config, setConfig] = useState(null);
    useEffect(() => {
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
    useEffect(() => {
        if (client && identified)
            void client.hint('reopen');
    }, [client, identified]);
    const subscribe = useMemo(() => (client ? client.subscribe : noopSubscribe), [client]);
    const read = useMemo(() => (client ? client.getSnapshot : () => EMPTY), [client]);
    const snapshot = useSyncExternalStore(subscribe, read, () => EMPTY);
    const value = useMemo(() => ({ ...snapshot, client, identified, config, badgeMode: props.badge || (config && config.badge) || 'unseen', unavailable: snapshot.error === 'inbox_disabled' }), [snapshot, client, identified, config, props.badge]);
    return (_jsx(InboxUiProvider, { value: ui, children: _jsx(InboxContext.Provider, { value: value, children: props.children }) }));
}
/** The inbox client and its snapshot. It re-renders once per change of the snapshot. */
export function useInbox() {
    const value = useContext(InboxContext);
    if (!value)
        throw new Error('useInbox needs an <InboxProvider> above it');
    return value;
}
