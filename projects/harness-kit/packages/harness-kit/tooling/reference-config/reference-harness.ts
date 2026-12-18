import { defineConfig } from '@microeinhundert/harness-kit';

import { GUARD_POLICIES } from './guard-policies.ts';
import { HAND_OFF_POLICIES } from './hand-off-policies.ts';
import { PERMISSION_RULES } from './permission-rules.ts';
import { PROJECTS } from './projects.ts';
import { SESSION_POLICIES } from './session-policies.ts';

/**
 * The reference configuration: every primitive of the reference harness in v1 scope
 * (`projects/harness-kit/docs/reference-harness/spec.md` §3: P1–P16, P18 and P20) as harness-kit entries and the
 * permission rules Claude Code enforces natively, written with stand-in names only (`stand-ins.ts`: the shared
 * branches `main`, `next` and `preview`, the tracker project `PROJ`, the second cluster CLI `opsctl`). Its folder is
 * kept whole, as a plugin's is, and every relative path in it is relative to that folder: the rules below `rules/`,
 * and the forge and tracker below `adapters/`, each an executable of the kit's protocol (`{ use: 'github', options }`
 * or `{ use: 'jira', options }` puts the kit's own in their place). A project runs it with `harness-kit --config
 * <folder>/reference-harness.ts`.
 */
export default defineConfig({
  adapters: {
    forge: {
      executable: './adapters/forge',
    },
    tracker: {
      executable: './adapters/tracker',
    },
  },
  // P18: a working copy whose `package.json` has a translations check calls for that gate, after its kind's own.
  gates: {
    derived: [
      {
        gate: {
          name: 'translations',
          run: 'pnpm run check:translations',
        },
        when: {
          file: 'package.json',
          path: ['scripts', 'check:translations'],
        },
      },
    ],
  },
  packageManager: 'pnpm',
  permissions: PERMISSION_RULES,
  policies: [...SESSION_POLICIES, ...GUARD_POLICIES, ...HAND_OFF_POLICIES],
  projects: PROJECTS,
});
