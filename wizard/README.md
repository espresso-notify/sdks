# @espresso-notify/wizard

The setup wizard of Espresso Notify. It signs you in from the terminal, lets you pick the project in your browser and wires the SDK into your app.

The package is published on npm. The setup guide is in the documentation: https://docs.espressonotify.com/docs/getting-started/setup-wizard

## Command

```bash
npx @espresso-notify/wizard
```

The command detects the platform of your app and sets up what it finds. Use `-i <name>` to choose the platform yourself. The platforms it supports, what it changes in your project and how to undo it are in the setup wizard page of the documentation: https://docs.espressonotify.com/docs/getting-started/setup-wizard

## Frameworks

For a website the wizard installs the browser package of the SDK, copies the service worker, creates the client module and adds one `import` where your app starts in the browser. It edits Vite with React, Preact, Vue, Svelte or Solid, Next.js, Nuxt, SvelteKit, Angular, Astro, SolidStart, Remix, React Router (framework mode), Create React App and Vue CLI. Gatsby, Docusaurus, Eleventy, Qwik and any other bundler stay a step by hand: the wizard installs the package and the worker and prints the module with the place to put it. The page of the documentation has the table with what it edits in each one, the minimum versions and the steps it leaves to you.

## Requirements

Node 18.18 or newer.

## Security

The package has no runtime dependency: the command is one readable file with a single bundled library, and its only network destination is the Espresso Notify API, for the browser sign-in. It sends no telemetry. What proves each statement, and how to verify a version you installed, is in [SECURITY.md](https://github.com/espresso-notify/sdks/blob/main/wizard/SECURITY.md).

## License

Apache-2.0. See `LICENSE` and `NOTICE`.
