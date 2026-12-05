"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SLOT_NAMES = void 0;
exports.useSlots = useSlots;
exports.pickSlots = pickSlots;
exports.SlotsProvider = SlotsProvider;
const jsx_runtime_1 = require("react/jsx-runtime");
const react_1 = require("react");
exports.SLOT_NAMES = ['renderBell', 'renderHeader', 'renderItem', 'renderEmpty', 'renderLoading', 'renderError', 'renderFooter', 'renderTabs'];
const SlotsContext = (0, react_1.createContext)({});
function useSlots() {
    return (0, react_1.useContext)(SlotsContext);
}
/** The slots among some props, and nothing else. */
function pickSlots(props) {
    const out = {};
    for (const name of exports.SLOT_NAMES)
        if (props[name])
            out[name] = props[name];
    return out;
}
/** Gives the parts below it the slots of this screen, over those of the screen above. */
function SlotsProvider(props) {
    const outer = useSlots();
    const merged = (0, react_1.useMemo)(() => ({ ...outer, ...props.slots }), [outer, props.slots]);
    return (0, jsx_runtime_1.jsx)(SlotsContext.Provider, { value: merged, children: props.children });
}
