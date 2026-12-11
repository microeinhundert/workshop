import type { ConfigEntryInput } from '@microeinhundert/harness-kit';

/**
 * The guards of an edit before it runs (P7 and P9). `self-protection` (writes to the settings, this configuration and
 * the session state, P7) is on by default. The reference harness's command guards (P5, P6, P8) are not carried: the kit
 * screens no Bash command.
 */
export const GUARD_POLICIES: readonly ConfigEntryInput[] = [
  {
    // P7: the mirrored decision records are edited at their source.
    id: 'generated-paths',
    options: {
      mirrors: [
        {
          hint: 'Edit the record at its source: {source}',
          path: 'docs/decisions',
        },
      ],
    },
    use: 'generated-paths',
  },
  {
    // P7: a GitOps repository is changed only in its manifest trees.
    id: 'manifest-edits',
    options: {
      allowOnly: ['apps/**', 'clusters/**', '**/kustomization.yaml', '**/kustomization.yml'],
    },
    stack: 'kustomize',
    use: 'allowed-paths',
  },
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
