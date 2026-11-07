import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** The folder of the text sources of the web templates. */
export const WEB_FIXTURES = path.resolve(__dirname, '..', '..', 'fixtures', 'web');

export type WebTemplate = 'vite-react-ts' | 'vite-vanilla' | 'next-app' | 'next-pages' | 'cra' | 'nuxt' | 'sveltekit' | 'angular' | 'remix' | 'astro' | 'plain' | 'vite-preact-ts' | 'vite-vue-ts' | 'vite-svelte-ts' | 'vite-solid-ts';
export const WEB_TEMPLATES: WebTemplate[] = ['vite-react-ts', 'vite-vanilla', 'next-app', 'next-pages', 'cra', 'nuxt', 'sveltekit', 'angular', 'remix', 'astro', 'plain', 'vite-preact-ts', 'vite-vue-ts', 'vite-svelte-ts', 'vite-solid-ts'];

/** The fixtures of the frameworks the wizard learns in setup-wizard-web-frameworks: not run through the generic loops of the older suites. */
export type WebFrameworkTemplate = 'vue-cli' | 'solidstart' | 'react-router-fw' | 'remix-no-entry' | 'astro-layout' | 'astro-island' | 'angular-ngmodule' | 'gatsby' | 'nuxt-app-dir';
export const WEB_FRAMEWORK_TEMPLATES: WebFrameworkTemplate[] = ['vue-cli', 'solidstart', 'react-router-fw', 'remix-no-entry', 'astro-layout', 'astro-island', 'angular-ngmodule', 'gatsby', 'nuxt-app-dir'];

/** Every file of a template fixture: relative path (with `/`) to its text. */
export function webFixture(template: WebTemplate | WebFrameworkTemplate): Record<string, string> {
  const root = path.join(WEB_FIXTURES, template);
  const files: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else files[path.relative(root, full).split(path.sep).join('/')] = readFileSync(full, 'utf8');
    }
  };
  walk(root);
  return files;
}

/** The fixture as the absolute-path map the in-memory file system takes, under `root` (and `extra` files on top). */
export function webApp(template: WebTemplate | WebFrameworkTemplate, root = '/work/app', extra: Record<string, string> = {}): Record<string, string> {
  const files: Record<string, string> = {};
  for (const [name, text] of Object.entries(webFixture(template))) files[`${root}/${name}`] = text;
  for (const [name, text] of Object.entries(extra)) files[`${root}/${name}`] = text;
  return files;
}

/** The worker of a fake `@espresso-notify/web` package: it holds the two markers the wizard looks for. */
export const FAKE_WORKER = 'self.addEventListener("push", (event) => {\n  clients.matchAll().then((all) => all.forEach((c) => c.postMessage({ type: "espresso:push", data: event.data })));\n});\n';
