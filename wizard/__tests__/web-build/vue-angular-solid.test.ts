// feature: platform.installer
/**
 * @jest-environment node
 *
 * SWF-11 (11.3, .4); SWF-03; SWF-04; SWF-05: the setup on a new Vue CLI, Angular (standalone, NgModule and the 17 line, whose
 * `src/assets` is not served at the root) and SolidStart app, built with the real tool of each. The harness is `harness.ts`.
 */
import { defineBuildProofs } from './harness';

defineBuildProofs('Vue CLI, Angular and SolidStart', [
  { fixture: 'vue-cli', framework: '@vue/cli-service', build: ['npm', 'run', 'build'], out: ['dist'] },
  { fixture: 'angular', label: 'angular-standalone', criteria: 'SWF-04.5', framework: '@angular/core', build: ['npx', 'ng', 'build'], out: ['dist/app/browser'] },
  { fixture: 'angular-ngmodule', criteria: 'SWF-04.5', framework: '@angular/core', build: ['npx', 'ng', 'build'], out: ['dist/app/browser'] },
  {
    // Angular 17 serves `src/assets` and not the root: the worker is a manual step (out is empty), but the app has to build.
    fixture: 'angular',
    label: 'angular-17',
    criteria: 'SWF-04.4, SWF-04.5',
    command: 'npx --package=@angular/cli@17.3.17 ng new app --skip-install --skip-git --defaults',
    framework: '@angular/core',
    build: ['npx', 'ng', 'build'],
    out: [],
    againExit: 2,
    flowMatch: /assets/,
  },
  { fixture: 'solidstart', framework: '@solidjs/start', build: ['npm', 'run', 'build'], out: ['.output/public', 'dist', 'dist/client'] },
]);
