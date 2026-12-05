"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SHEET_QUERY = void 0;
exports.useMediaQuery = useMediaQuery;
const react_1 = require("react");
/** Whether a media query matches. False on the server and before mount, so the first client render agrees with the server one. */
function useMediaQuery(query) {
    const [matches, setMatches] = (0, react_1.useState)(false);
    (0, react_1.useEffect)(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
            return undefined;
        const list = window.matchMedia(query);
        const update = () => setMatches(list.matches);
        update();
        if (list.addEventListener)
            list.addEventListener('change', update);
        else
            list.addListener(update);
        return () => {
            if (list.removeEventListener)
                list.removeEventListener('change', update);
            else
                list.removeListener(update);
        };
    }, [query]);
    return matches;
}
/** The width under which the dropdown becomes a full-height sheet. */
exports.SHEET_QUERY = '(max-width: 639.98px)';
