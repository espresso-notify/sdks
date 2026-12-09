# Changelog

All notable changes to `@espresso-notify/web` are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the package follows [Semantic Versioning](https://semver.org/).

## Unreleased

## 0.2.2 - 2026-12-09

### Added

- The subscription tells the server which browser the visitor has and which phone: `device_brand` and `device_model` travel with it, taken from the UA Client Hints of the browser (the model is the high-entropy `model` hint) and, for a browser with no hints, from the family of the browser. The SDK asks the browser once and waits at most 200 ms for the answer: a browser that has no hints, that refuses or that takes too long leaves the fields empty and the subscription goes on as it was. Nothing is probed, and the name of the device is never read.

### Changed

- `identify` no longer does nothing when the browser has no push subscription: the page keeps the user and the identity token in memory, so `push.inbox` lists, marks and deletes the messages of a visitor who never accepted push, and no device route is called. The subscription that comes later (`subscribe`, `trySubscribe`) sends the held user, name and token to the server once, and `unsubscribe` and `forgetDevice` drop it. No new public symbol.
- **Behavior change:** `archiveRead` and `archiveAll` of `push.inbox` now resolve with the ids the API archived (at most 500), and `unarchive` sends more than 100 ids in requests of 100, in order, stopping at the first refusal with `remaining` on the error. If your page has its own implementation of the inbox client (a test double, for example), change the return type of `archiveRead` and `archiveAll` to `Promise<string[]>`; code that only calls them keeps working.
- The SDK follows the time zone of the browser without a reload: when the page gets the focus in another time zone it sends the subscription again once, five seconds after the change.

### Security

- `forgetDevice()` on a browser with no push subscription also erases the cached in-app messages and queued in-app events of the user, and the stored inbox is erased on `identify`, `unsubscribe` and `forgetDevice` also when the chunk that erases it cannot be loaded.
- Signing the user out now also reaches what an earlier page left in the browser: after a reload, `unsubscribe()`, `forgetDevice()` and `identify` with another user erase the previous user's cached in-app messages, queued in-app events, stored inbox copy and queued inbox actions, also when `push.inbox` was never used on the page, and `unsubscribe()` on a page that did not call `subscribe` removes the subscription the browser has. Inbox copies written by an earlier version are erased only after that user is identified again with this version.
- A switch to another user now erases the previous user's cached in-app messages and queued in-app events also when the page was reloaded since that user was identified (before, a page whose in-app messages were anonymous or not started left them in the browser).
- Behavior change: a switch to another user fails closed. When the browser's subscription is linked to another user and `identify` fails with any error, the page forgets the previous user (identity token, held user, in-app data, inbox), the subscription is removed on the server and tried again until the API confirms it (once per page load and before each `identify` and `subscribe`), and the error of the call is thrown as before. The browser keeps its push subscription and permission, so the next successful `identify` or `subscribe` sends it again with no prompt. A switch also gives up the retries of the previous user's `trackEvent`. Copy `sw.js` again after the update: the new worker never moves a user whose removal is pending to a new subscription. No new public symbol.

## 0.2.1 - 2026-11-21

### Added

- `setLanguage(language)`: the page sets the language of the person (`pt-BR`, `es`) and the SDK sends it as `language` of the browser. A browser already subscribed sends it at once and keeps the user `identify` linked; `null` forgets the choice.
- Every call to the subscription route now carries `locale`, the language of the browser (`navigator.language`), and the API keeps it with the language in the metadata of the subscription, under the names `locale` and `language`, which are reserved: a key of your own with either name in `updateMetadata` is replaced, and the other keys are kept. The SDK never fills `language` with the language of the browser.
- `WebPushClientOptions.fallbackTitle`: the title the service worker shows for a push that arrives with none. Without it the worker uses the host name of your site, never the fixed word `Notification`.

### Changed

- The version moves to 0.2.1 so that what is listed above reaches npm. Only the Web SDK moves: the React Native SDK stays at 0.2.0.

## 0.2.0 - 2026-11-06

### Changed

- The version moves to 0.2.0 together with the React Native SDK, the Node.js library and the new setup wizard `@espresso-notify/wizard`. The API of the package does not change.

### Added

- `push.inApp`, with sixteen methods (`start`, `pause`, `resume`, `setEnabled`, `screen`, `track`, `setContext`, `refresh`, `explain`, `onBeforeDisplay`, `on`, `registerRenderer`, `dismissCurrent`, `notifyReady`, `suppressUntil` and `clear`) that start, hold and read the in-app messages of a project on a site. The messages are drawn in a sandboxed frame, work offline from the set the client keeps, and follow the user after `identify`.
- `trackEvent`, `identify` and `unsubscribe` feed the in-app messages without a second call, and an open page listens to the notification that was opened and to the push received, to fire the `push_open` trigger and refresh the messages.
- The registration of a browser answers `in_app_device_id` and, once, `in_app_device_secret`, which the client keeps and sends only in request headers, so a message sent to one browser reaches only that browser.

## 0.1.0 - 2026-11-03

### Changed

- **Breaking:** the proof of identity is a JWT signed by your server, not an HMAC. `identify` and `forgetDevice` take `identityToken` in place of `identityHash`, and `getPreferences` and `setPreferences` take an optional `{ identityToken, externalId }`. The API answers 400 `identity_hash_unsupported` to a call that still sends the old field. What to do: sign an ES256 JWT with the key you generate in the dashboard (`sub` is the external id, `aud` is the public id of the project), pass it as `identityToken`, and set `identityTokenProvider` on the client to renew an expired token. `c6dff6f51`

### Added

- `WebPushClientOptions.identityTokenProvider`: when the API answers 401 `identity_token_expired`, the client asks your page for a new token once with the `externalId`, keeps it in memory and repeats the call once. Calls of one user that expire together share one provider call; any other error, no provider, a provider that fails or a second failure reaches your code with no further try. `c6dff6f51`
- The client keeps the identity token of each user in memory only, sends it on the later calls of that user, and forgets it on `unsubscribe()` and on a successful `forgetDevice()`. `c6dff6f51`

### Fixed

- When the registration rule skips `identify` because the same user and token were already sent in this session, the client now keeps the user and the token, so a later `getPreferences`, `setPreferences` or `forgetDevice` without options carries the token and renews it when it expires. `b40be7c45`

## 0.0.3 - 2026-10-23

The release that licenses the package under the Apache License 2.0 and gives the npm page a new description. The code of the SDK is the same as in `0.0.2`, except for the version it reports.

### Changed

- The license of the package is the Apache License 2.0, with a `NOTICE` file in the package. Versions `0.0.1` and `0.0.2` stay under the MIT license; every version from `0.0.3` on is Apache 2.0.
- The npm page has a new description and new search keywords, and the README opens with the description and the install command.
- The README says that `0.0.1` and `0.0.2` were published under the MIT license.

## 0.0.2 - 2026-10-23

The release that opens the documentation from the npm page and names the maintainer. The code of the SDK is the same as in `0.0.1`, except for the version it reports.

### Changed

- The "Homepage" button of the npm page opens the documentation of the Web SDK, and the README starts with the links of the website, the documentation, the dashboard, the changelog and the repository.
- The README no longer says that the package is not on npm yet.
- `SECURITY.md` says that the workflow of the public repository only stages a version, and that a maintainer approves it on npmjs.com with two-factor authentication.
- The `package.json` names the company as the author and the maintainer as a contributor, so the npm page shows who maintains the package; no e-mail is published.

## 0.0.1 - 2026-10-23

The first release, published to npm with provenance from the public repository `espresso-notify/sdks`.

### Added

Privacy, preferences and events (the browser can do what the React Native SDK does, with the public key only):

- `forgetDevice(options?)` erases this browser, its delivery records and events and, when no other device is left, its user, then drops the local record and the browser subscription. It sends the `identityHash` when the project verifies identities, keeps the subscription and the local record when the call fails so the site can try again, and rejects with `no_subscription` when the browser has none.
- `getPreferences()` and `setPreferences(preferences)` read and save the category opt-outs of the person this browser is linked to by `identify`. A list of 1 to 50 items, each a `categoryIdentifier` of 1 to 64 bytes and a boolean `optedOut`, is checked before any call.
- `trySubscribe({ consent })` and `subscribe({ consent })` record the acceptance of the visitor on the subscription: the time of the server, a `version` (up to 64 characters) and a `source` (up to 32). A size over the limit fails with `invalid_consent` before the permission prompt and before any call. Without `consent` nothing is recorded and a record stored earlier is kept.
- `trackEvent(name)` reports a business event of the person this browser is linked to, and `trackConversion(notificationId)` reports the `converted` event of a notification delivered to this browser. Neither throws, queues or retries. Journeys react to an event only when the person also has a mobile device.
- `EspressoNotifyHttpError` (with `status` and `code`) is the error of a call the API answered outside 2xx, `EspressoNotifyError` (with `code`, today `no_subscription`) is the error of a call that cannot be made from this browser, and `validatePreferences(list)` and `isValidEventName(name)` are the checks the methods run before the network, exported so a form can run them too.

Reliability (the same behaviour as the React Native SDK):

- The subscription post, the read of the VAPID key and `identify` are tried again when the failure can pass (no answer, 408, 429 or 5xx): up to 6 tries in all, with a random wait from 0 up to 1 second that doubles with each failure up to 5 minutes, or the `Retry-After` of the answer plus a random 0 to 25% when it asks for 60 seconds or less. A longer `Retry-After` is not waited for: the call fails at once with the same error and nothing is remembered. Any other 4xx is final.
- The subscription post and `identify` go out only when something changed (the subscription, the VAPID key, the time zone, the version of the SDK, `appVersion`, and for `identify` the user, the name and the proof) or in a new session: a new tab or window, or a page opened or shown again 30 minutes or more after it was last seen. Only hashes are stored, in `localStorage` and `sessionStorage`, and a failure is not remembered.
- The `appVersion` option of `WebPushClient`: a new value makes the next page load post the subscription and `identify` again.

The rest of the surface of the first release:

- `WebPushClient` with `trySubscribe()`, `subscribe()`, `unsubscribe()`, `identify()`, `updateMetadata()`, `getSubscription()`, `isSupported()`, `getSupport()`, `getPermissionState()`, `requestPermission()` and `onPush()`, the functions of the same names for support and permission, and `SubscribeError`.
- The service worker, with the installer `npx @espresso-notify/web <folder>`: it shows a notification for every push, opens the `web_url` of a click and reports `opened` and `clicked`, shows action buttons, `tag` and `badge`, and subscribes again with the same key on `pushsubscriptionchange`.
- The browser time zone goes with the subscription, a subscription moves to a rotated VAPID key in the next session.

### Security

- A secret key (`sk_`) is refused by the constructor, and none of the new methods reaches the network with it.
- The built package talks only to `https://api.espressonotify.com`, and `npm pack` refuses a `dist` that still holds the placeholder of the API URL.
- The tarball holds `dist`, `README.md`, `LICENSE`, `SECURITY.md` and this `CHANGELOG.md`, and nothing else.
