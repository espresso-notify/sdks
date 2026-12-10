import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
/** The height the on-screen keyboard takes from the bottom of the window, 0 when it is hidden. */
export function useKeyboardHeight() {
    const [height, setHeight] = useState(0);
    useEffect(() => {
        const ios = Platform.OS === 'ios';
        const show = Keyboard.addListener(ios ? 'keyboardWillChangeFrame' : 'keyboardDidShow', (event) => setHeight(Math.max(0, event.endCoordinates ? event.endCoordinates.height : 0)));
        const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setHeight(0));
        return () => {
            show.remove();
            hide.remove();
        };
    }, []);
    return height;
}
