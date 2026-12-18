import type { ConfigEntryInput } from '@microeinhundert/harness-kit';

/**
 * The guards of a tool call before it runs that Claude Code's permission rules cannot express (P9): what they refuse
 * by a command's text alone is in `permission-rules.ts`.
 */
export const GUARD_POLICIES: readonly ConfigEntryInput[] = [
  {
    // P9: a new migration is stamped with the time it is written.
    id: 'migration-timestamp',
    options: {
      glob: 'db/migrate/*.rb',
      nameRegex: '^(\\d{14})_',
    },
    stack: 'ruby',
    use: 'new-file',
  },
];
