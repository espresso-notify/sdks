"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createBroadcastSync = createBroadcastSync;
const HEARTBEAT_MS = 10000;
const PEER_TTL_MS = 25000;
function createBroadcastSync(opts) {
    const { ports } = opts;
    const id = ports.uuid();
    const peers = new Map();
    const handlers = [];
    let visible = opts.visible !== false;
    let channel = null;
    let beat = null;
    const send = (t, p) => {
        try {
            if (channel)
                channel.postMessage({ s: id, t, p });
        }
        catch (_a) {
            /* a channel that fails is a tab without peers */
        }
    };
    const announce = (t) => send(t, visible);
    try {
        channel = opts.factory ? opts.factory(opts.name) : null;
        if (channel) {
            channel.onmessage = (event) => {
                const m = event && event.data;
                if (!m || typeof m.s !== 'string' || typeof m.t !== 'string' || m.s === id)
                    return;
                if (m.t === 'bye')
                    peers.delete(m.s);
                else if (m.t === 'hello' || m.t === 'here') {
                    peers.set(m.s, { at: ports.now(), visible: m.p === true });
                    if (m.t === 'hello')
                        announce('here');
                }
                else {
                    for (const h of handlers.slice()) {
                        try {
                            h(m.t, m.p);
                        }
                        catch (_a) {
                            /* one handler never blocks the others */
                        }
                    }
                }
            };
            const tick = () => {
                announce('here');
                beat = ports.setTimer(tick, HEARTBEAT_MS);
            };
            announce('hello');
            beat = ports.setTimer(tick, HEARTBEAT_MS);
        }
    }
    catch (_a) {
        channel = null;
    }
    return {
        id,
        post: (type, payload) => send(type, payload),
        onMessage(handler) {
            handlers.push(handler);
            return () => void handlers.splice(handlers.indexOf(handler) >>> 0, 1);
        },
        setVisible(next) {
            if (visible === next)
                return;
            visible = next;
            announce('here');
        },
        isLeader() {
            if (!visible)
                return false;
            const now = ports.now();
            for (const [peer, info] of peers)
                if (info.visible && now - info.at <= PEER_TTL_MS && peer < id)
                    return false;
            return true;
        },
        close() {
            if (beat !== null)
                ports.clearTimer(beat);
            beat = null;
            send('bye');
            if (channel) {
                channel.onmessage = null;
                try {
                    channel.close();
                }
                catch (_a) {
                    /* already closed */
                }
            }
            channel = null;
            handlers.length = 0;
        },
    };
}
