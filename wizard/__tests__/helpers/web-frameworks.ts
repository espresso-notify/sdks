import type { WebFrameworkTemplate, WebTemplate } from './web';

/** Every fixture of `lock.json` the properties cover: the frameworks the wizard edits, and the older ones. */
export const COVERED: (WebTemplate | WebFrameworkTemplate)[] = [
  'vite-react-ts', 'vite-preact-ts', 'vite-vue-ts', 'vite-svelte-ts', 'vite-solid-ts', 'vite-vanilla', 'vue-cli', 'solidstart', 'angular', 'angular-ngmodule',
  'remix', 'remix-no-entry', 'react-router-fw', 'astro', 'astro-layout', 'astro-island', 'next-app', 'next-pages', 'cra', 'nuxt', 'nuxt-app-dir', 'sveltekit',
];
