import { HOUSE_PRESET } from '@microeinhundert/oxlint-config/preset';
import { withRulePlugins } from '@microeinhundert/oxlint-config/rule-plugins';
import { STUDIO_RULES } from '@microeinhundert/studio-lint-rules/rules';
import type { OxlintConfig } from 'vite-plus/lint';

import { GENERATED_PATHS } from '../vite/project-paths.ts';
import { SITE_EXEMPTIONS } from './site-exemptions.ts';

/**
 * The house preset with the Studio's own rules.
 */
const PRESET_WITH_STUDIO_RULES = withRulePlugins(HOUSE_PRESET, [STUDIO_RULES]);

/**
 * The Site's Oxlint configuration: the house preset with the Studio's own rules, the Site's architecture rule (the
 * `site` plugin in `tooling/lint/`) and the Site's own exemptions. Generated files are not linted.
 */
export const SITE_LINT: OxlintConfig = {
  ...PRESET_WITH_STUDIO_RULES,
  ignorePatterns: GENERATED_PATHS,
  jsPlugins: [...(PRESET_WITH_STUDIO_RULES.jsPlugins ?? []), './tooling/lint/site-plugin.ts'],
  overrides: [...(PRESET_WITH_STUDIO_RULES.overrides ?? []), ...SITE_EXEMPTIONS],
  rules: {
    ...PRESET_WITH_STUDIO_RULES.rules,
    // The UI kit's `Modal`, `AlertModal` and `Sheet` wrap the kit's `Dialog`, so their `onOpen` carries a request.
    'house/child-named-messages': [
      'error',
      {
        requestWrappers: ['AlertModal', 'Modal', 'Sheet'],
      },
    ],
    // `libraryScene` renders the library page with `HtmlScene.make`, so its tests are scenes.
    'house/effect-ui-test-file-kind': [
      'error',
      {
        sceneHelpers: ['libraryScene'],
      },
    ],
    // The Site lifts a `Result` with `domain(() => …)`, and no module reads configuration from the Worker's `env`
    // record.
    'house/no-effect-from-result': 'error',
    // A command settles its call with `settleCall` (`src/shared/model/call-failure.ts`), never with `Effect.ignore`.
    'house/no-silent-command-failure': 'error',
    // The Worker reads a body into memory only through the bounded readers of `src/shared/api/byte-stream.ts`.
    'house/no-unbounded-byte-buffer': 'error',
    'house/no-worker-environment-import': 'error',
    // A use case's `lib/*-service.ts` module exports exactly one service.
    'house/single-service-module': 'error',
    'site/hexagonal-architecture': 'error',
    // `settleCall` lives in the Site (`src/shared/model/call-failure.ts`), so only the Site's commands can settle with
    // it. A `client/` module's helpers run inside commands, so a bare `Effect.ignore` there is as silent as one in a
    // command: `ignoreLogged` and `ignoreCauseLogged`.
    'studio/no-bare-ignore-in-client-module': 'error',
    // A message or event names what happened: two values of a flag are two messages (`StartedRun`, `EndedRun`).
    'studio/no-boolean-literal-in-message': 'error',
    // A use case reads what a save of a generation record did (`SaveOutcome`) before it announces or cleans up.
    'studio/no-discarded-save-outcome': 'error',
    // A statement spells no stored status: rows that were not deleted come from `liveGenerationRows`
    // (`src/shared/api/database/live-generation-rows.ts`), the statuses a save replaces from the transition table.
    'studio/no-status-literal-in-sql': 'error',
    'studio/require-settle-call': 'error',
    // Every statement of a per-user SQL adapter names `user_id`; one scoped elsewhere or global carries
    // `studio-allow-unscoped-sql`.
    'studio/require-user-scoped-sql': 'error',
  },
};
