import type { Schema } from 'effect';

/**
 * What a test knows of a built-in Policy: its name, options it accepts, and the programs it starts when
 * `harness-kit explain` runs it, each of which it starts to read what its Decision depends on: git with a subcommand
 * that only reads, `df` for the free disk space, and the executable of an external Policy, whose answer is the
 * Decision.
 */
export interface ExplainedBuiltIn {
  readonly name: string;
  readonly options: Schema.Json;
  readonly starts: readonly string[];
}

/**
 * A built-in that takes no options and starts nothing.
 */
const quiet = (name: string): ExplainedBuiltIn => {
  return {
    name,
    options: {},
    starts: [],
  };
};

/**
 * A built-in that starts nothing, with the options it needs.
 */
const quietWith = (name: string, options: Schema.Json): ExplainedBuiltIn => {
  return {
    name,
    options,
    starts: [],
  };
};

/**
 * A built-in that takes no options and reads the repository through git.
 */
const readsGit = (name: string): ExplainedBuiltIn => {
  return {
    name,
    options: {},
    starts: ['git'],
  };
};

/**
 * Every built-in Policy with what `harness-kit explain` may start for it, sorted by name.
 */
export const EXPLAINED_BUILT_INS: readonly ExplainedBuiltIn[] = [
  quietWith('allowed-paths', {
    allowOnly: ['src/**'],
  }),
  readsGit('branch-name'),
  quiet('branch-switch'),
  quiet('codegraph'),
  quiet('command-policy'),
  quiet('commit-subject'),
  {
    name: 'external',
    options: {
      adapter: 'guard',
      events: ['PreToolUse'],
    },
    starts: ['external'],
  },
  quiet('forge-guard'),
  quietWith('format-on-edit', {
    formatters: [
      {
        glob: '**/*.ts',
        run: ['tidy', '{file}'],
      },
    ],
    shellWrites: true,
  }),
  quietWith('generated-paths', {
    mirrors: [
      {
        path: 'docs/decisions',
      },
    ],
  }),
  quiet('hook-bypass'),
  quiet('keep-awake'),
  quiet('merge-method'),
  quietWith('new-file', {
    glob: 'db/migrate/*.rb',
    nameRegex: String.raw`^(\d{14})_`,
    timestampWithinMinutes: 15,
  }),
  quiet('plugin-freshness'),
  quietWith('protected-paths', {
    paths: ['secrets/**'],
  }),
  quiet('pull-request'),
  readsGit('push-target'),
  quiet('readonly-agents'),
  quiet('references'),
  {
    name: 'rules',
    options: {
      sources: [
        {
          from: 'harness-rules',
          scope: 'always',
        },
      ],
    },
    starts: ['git'],
  },
  quiet('self-protection'),
  quiet('stage-scope'),
  quiet('stash-safety'),
  quietWith('status-sync', {
    roles: [
      {
        role: 'in_flight',
        status: 'In Progress',
      },
    ],
  }),
  quietWith('stop-command', {
    run: 'true',
  }),
  quiet('toolchain'),
  quiet('tracker-fields'),
  quiet('work-saved'),
  quiet('workspace-links'),
  {
    name: 'worktree-health',
    options: {},
    starts: ['df', 'git'],
  },
];
