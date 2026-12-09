"use strict";
/**
 * The origin of a tap (security-audit-fixes-run2-front3, NV-13 and FE-21).
 *
 * The SDK does not draw the notification of an Espresso Notify push in Expo and React Native CLI mode: the system, FCM or
 * expo-notifications does, so there is nothing to sign (the native Android SDK signs the Intent of the notifications it
 * draws itself). What an Espresso push carries, and nothing else does, is the id the server writes into its data:
 * `notificationId`, a decimal number, which replaces a customer key of the same name. So a response is a tap on an
 * Espresso Notify message only when the id of its data has that form. A local notification, a push of another sender and an
 * Intent another app started (expo-notifications before SDK 57 turns the extras of any Intent into a response) carry no such
 * id and reach the app untouched: no handler, no `push_open` trigger, no deep link and no `opened`, `clicked` or `dismissed`.
 *
 * What this does not do: a response made on purpose with a well-formed id still passes. The server accepts an `opened` for a
 * notification of the project that was delivered to that device, once; the handlers and the in-app trigger have no such check.
 * @internal
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isEspressoNotificationId = isEspressoNotificationId;
exports.espressoTapsOnly = espressoTapsOnly;
/** The most digits an id keeps: 15 digits are always a safe integer. */
const MAX_ID_DIGITS = 15;
const ID_TEXT = new RegExp(`^[1-9][0-9]{0,${MAX_ID_DIGITS - 1}}$`);
/** True for the id of a notification of the server: a positive whole number, as text of digits (what a push carries) or as a number. */
function isEspressoNotificationId(id) {
    if (typeof id === 'number')
        return Number.isSafeInteger(id) && id > 0;
    return typeof id === 'string' && ID_TEXT.test(id);
}
/**
 * The listener of a tap that stops what is not a tap on an Espresso Notify push: it hands the tap to `handle` only when the
 * id the adapter read is the form of a notification id.
 */
function espressoTapsOnly(handle) {
    return (info) => {
        if (isEspressoNotificationId(info === null || info === void 0 ? void 0 : info.notificationId))
            handle(info);
    };
}
