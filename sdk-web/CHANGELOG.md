# Changelog

All notable changes to `@espresso-notify/web` are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the package follows [Semantic Versioning](https://semver.org/).

## Unreleased

## 0.2.1 - Unreleased

### Added

- `setLanguage(language)`: the page sets the language of the person (`pt-BR`, `es`) and the SDK sends it as `language` of the browser. A browser already subscribed sends it at once and keeps the user `identify` linked; `null` forgets the choice.
- Every call to the subscription route now carries `locale`, the language of the browser (`navigator.language`), and the API keeps it with the language in the metadata of the subscription, under the names `locale` and `language`, which are reserved: a key of your own with either name in `updateMetadata` is replaced, and the other keys are kept. The SDK never fills `language` with the language of the browser.
- `WebPushClientOptions.fallbackTitle`: the title the service worker shows for a push that arrives with none. Without it the worker uses the host name of your site, never the fixed word `Notification`.

### Changed

- The version moves to 0.2.1 so that what is listed above reaches npm. Only the Web SDK moves: the React Native SDK stays at 0.2.0. The date of the version is written on the day it is published.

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
