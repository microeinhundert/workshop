import type { ConfigEntryInput } from '@microeinhundert/harness-kit';

import { SHARED_BRANCHES, TRACKER_PROJECT } from './stand-ins.ts';

/**
 * The checks a turn's end hands off through (P11–P14): each blocks the stop once per state, judges only what the
 * session touched and names the fix.
 */
export const HAND_OFF_POLICIES: readonly ConfigEntryInput[] = [
  {
    // P11: lint, scoped to the session's change.
    id: 'lint',
    options: {
      diffBase: [
        'session-start',
        {
          mergeBase: 'origin/main',
        },
      ],
      fallbackRun: 'pnpm run lint',
      output: {
        dedupe: 'tsc',
        maxLineChars: 300,
        maxLines: 120,
      },
      require: {
        file: 'node_modules/.bin/turbo',
        hint: 'pnpm install',
      },
      retryOnExit: [130, 143],
      run: 'pnpm exec turbo run lint --filter=...[{diff_base}]',
      whenChanged: ['apps/**', 'packages/**'],
    },
    stack: 'node',
    use: 'stop-command',
  },
  {
    // P12: every branch the session touched is committed and pushed.
    id: 'work-saved',
    options: {
      protectedBranches: SHARED_BRANCHES,
    },
    use: 'work-saved',
  },
  {
    // P13: a work branch has a current pull request.
    id: 'pull-request',
    options: {
      protectedBranches: SHARED_BRANCHES,
    },
    use: 'pull-request',
  },
  {
    // P14: every issue or pull request the reply names is a link.
    id: 'references',
    options: {
      keyPrefixes: [TRACKER_PROJECT],
    },
    use: 'references',
  },
];
