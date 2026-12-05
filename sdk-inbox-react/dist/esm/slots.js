import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext, useMemo } from 'react';
export const SLOT_NAMES = ['renderBell', 'renderHeader', 'renderItem', 'renderEmpty', 'renderLoading', 'renderError', 'renderFooter', 'renderTabs'];
const SlotsContext = createContext({});
export function useSlots() {
    return useContext(SlotsContext);
}
/** The slots among some props, and nothing else. */
export function pickSlots(props) {
    const out = {};
    for (const name of SLOT_NAMES)
        if (props[name])
            out[name] = props[name];
    return out;
}
/** Gives the parts below it the slots of this screen, over those of the screen above. */
export function SlotsProvider(props) {
    const outer = useSlots();
    const merged = useMemo(() => ({ ...outer, ...props.slots }), [outer, props.slots]);
    return _jsx(SlotsContext.Provider, { value: merged, children: props.children });
}
