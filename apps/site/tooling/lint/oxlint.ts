import { STUDIO_LINT } from '@studio/oxlint-config/preset';
import type { OxlintConfig } from 'vite-plus/lint';

import { GENERATED_PATHS } from '../vite/project-paths.ts';
import { SITE_EXEMPTIONS } from './site-exemptions.ts';

/**
 * The Site's Oxlint configuration: the Studio's shared preset, the Site's architecture rule (the `site` plugin in
 * `tooling/lint/`) and the Site's own exemptions. Generated files are not linted.
 */
export const SITE_LINT: OxlintConfig = {
  ...STUDIO_LINT,
  ignorePatterns: GENERATED_PATHS,
  jsPlugins: [...(STUDIO_LINT.jsPlugins ?? []), './tooling/lint/site-plugin.ts'],
  overrides: [...(STUDIO_LINT.overrides ?? []), ...SITE_EXEMPTIONS],
  rules: {
    ...STUDIO_LINT.rules,
    'site/hexagonal-architecture': 'error',
    // `libraryScene` renders the library page with `HtmlScene.make`, so its tests are scenes.
    'studio/effect-ui-test-file-kind': [
      'error',
      {
        sceneHelpers: ['libraryScene'],
      },
    ],
    // The Site lifts a `Result` with `domain(() => …)`, and no module reads configuration from the Worker's `env` record.
    'studio/no-effect-from-result': 'error',
    // A command settles its call with `settleCall` (`src/shared/model/call-failure.ts`), never with `Effect.ignore`.
    'studio/no-silent-command-failure': 'error',
    // The Worker reads a body into memory only through the bounded readers of `src/shared/api/byte-stream.ts`.
    'studio/no-unbounded-byte-buffer': 'error',
    'studio/no-worker-environment-import': 'error',
    // `settleCall` lives in the Site (`src/shared/model/call-failure.ts`), so only the Site's commands can settle with it.
    'studio/require-settle-call': 'error',
    // Every statement of a per-user SQL adapter names `user_id`; one scoped elsewhere or global carries `studio-allow-unscoped-sql`.
    'studio/require-user-scoped-sql': 'error',
    // A use case's `lib/*-service.ts` module exports exactly one service.
    'studio/single-service-module': 'error',
  },
};
