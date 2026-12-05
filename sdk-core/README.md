# @espresso-notify/core

The headless core of the Espresso Notify SDKs for the web and React Native: the request layer, the storage, the offline queue and the inbox client, with no screen, no React and no DOM. The ready-made inbox screens, [`@espresso-notify/inbox-react`](https://www.npmjs.com/package/@espresso-notify/inbox-react) and [`@espresso-notify/inbox-react-native`](https://www.npmjs.com/package/@espresso-notify/inbox-react-native), are built on it. Use it directly when you draw the inbox yourself.

```bash
npm install @espresso-notify/core
```

```ts
import { createInboxClient } from "@espresso-notify/core/inbox";
```

The guide, the methods and the errors are in the [inbox client page](https://docs.espressonotify.com/docs/sdks/inbox-core) of the documentation.

Licensed under the Apache License 2.0. The name and logo "Espresso Notify" are trademarks of Caffeee Labs and are not licensed under it.
