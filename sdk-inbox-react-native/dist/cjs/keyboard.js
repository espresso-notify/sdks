"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.useKeyboardHeight = useKeyboardHeight;
const react_1 = require("react");
const react_native_1 = require("react-native");
/** The height the on-screen keyboard takes from the bottom of the window, 0 when it is hidden. */
function useKeyboardHeight() {
    const [height, setHeight] = (0, react_1.useState)(0);
    (0, react_1.useEffect)(() => {
        const ios = react_native_1.Platform.OS === 'ios';
        const show = react_native_1.Keyboard.addListener(ios ? 'keyboardWillChangeFrame' : 'keyboardDidShow', (event) => setHeight(Math.max(0, event.endCoordinates ? event.endCoordinates.height : 0)));
        const hide = react_native_1.Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setHeight(0));
        return () => {
            show.remove();
            hide.remove();
        };
    }, []);
    return height;
}
