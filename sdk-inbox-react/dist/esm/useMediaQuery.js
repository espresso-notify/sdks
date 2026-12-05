import { useEffect, useState } from 'react';
/** Whether a media query matches. False on the server and before mount, so the first client render agrees with the server one. */
export function useMediaQuery(query) {
    const [matches, setMatches] = useState(false);
    useEffect(() => {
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
export const SHEET_QUERY = '(max-width: 639.98px)';
