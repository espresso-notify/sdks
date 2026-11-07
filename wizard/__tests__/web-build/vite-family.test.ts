// feature: platform.installer
/**
 * @jest-environment node
 *
 * SWF-11 (11.3, .4, .6): the setup on a new Vite app of each interface library, built with the real tools of the template
 * (`tsc`, `vue-tsc`, `svelte-check`, `vite build`). The harness is `harness.ts`.
 */
import { defineBuildProofs } from './harness';

defineBuildProofs('vite family', [
  { fixture: 'vite-react-ts', framework: 'vite', build: ['npm', 'run', 'build'], out: ['dist'] },
  { fixture: 'vite-preact-ts', framework: 'vite', build: ['npm', 'run', 'build'], out: ['dist'] },
  { fixture: 'vite-vue-ts', framework: 'vite', build: ['npm', 'run', 'build'], out: ['dist'] },
  { fixture: 'vite-svelte-ts', framework: 'vite', check: [['npm', 'run', 'check']], build: ['npm', 'run', 'build'], out: ['dist'] },
  { fixture: 'vite-solid-ts', framework: 'vite', build: ['npm', 'run', 'build'], out: ['dist'] },
]);
