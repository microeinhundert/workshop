import { assert, layer } from '@effect/vitest';
import { git, recordingSpawner, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Effect, FileSystem, Order, Path, pipe, Record, type Schema, String, Tuple } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { type BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { hookInputOf, hookPayloadOf, postToolUseEdit, preToolUse, sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { fixtureExecutable } from '#tests/helpers/fixture-executables.ts';
import { commitAll } from '#tests/helpers/git-repositories.ts';
import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';
import { editIn } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The name of a built-in Policy constructor.
 */
type BuiltInName = (typeof BUILT_IN_CONSTRUCTORS)[number]['name'];

/**
 * What the case knows of a built-in Policy: options it accepts, and the programs it starts when `harness-kit explain`
 * runs it, each of which it starts to read what its Decision depends on: git with a subcommand that only reads, `df`
 * for the free disk space, and the executable of an external Policy, whose answer is the Decision.
 */
interface ExplainedBuiltIn {
  readonly options: Schema.Json;
  readonly starts: readonly string[];
}

/**
 * A built-in that takes no options and starts nothing.
 */
const QUIET: ExplainedBuiltIn = {
  options: {},
  starts: [],
};

/**
 * A built-in that takes no options and reads the repository through git.
 */
const READS_GIT: ExplainedBuiltIn = {
  options: {},
  starts: ['git'],
};

/**
 * Every built-in Policy with what `harness-kit explain` may start for it; a new built-in has no entry until it is
 * added here, which the type check refuses.
 */
const BUILT_INS: { readonly [Name in BuiltInName]: ExplainedBuiltIn } = {
  'allowed-paths': {
    options: {
      allowOnly: ['src/**'],
    },
    starts: [],
  },
  'branch-name': READS_GIT,
  'branch-switch': QUIET,
  codegraph: QUIET,
  'command-policy': QUIET,
  'commit-subject': QUIET,
  external: {
    options: {
      adapter: 'guard',
      events: ['PreToolUse'],
    },
    starts: ['external'],
  },
  'forge-guard': QUIET,
  'format-on-edit': {
    options: {
      formatters: [
        {
          glob: '**/*.ts',
          run: ['tidy', '{file}'],
        },
      ],
      shellWrites: true,
    },
    starts: [],
  },
  'generated-paths': {
    options: {
      mirrors: [
        {
          path: 'docs/decisions',
        },
      ],
    },
    starts: [],
  },
  'hook-bypass': QUIET,
  'keep-awake': QUIET,
  'merge-method': QUIET,
  'new-file': {
    options: {
      glob: 'db/migrate/*.rb',
      nameRegex: '^(\\d{14})_',
      timestampWithinMinutes: 15,
    },
    starts: [],
  },
  'plugin-freshness': QUIET,
  'protected-paths': {
    options: {
      paths: ['secrets/**'],
    },
    starts: [],
  },
  'pull-request': QUIET,
  'push-target': READS_GIT,
  'readonly-agents': QUIET,
  references: QUIET,
  rules: {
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
  'self-protection': QUIET,
  'stage-scope': QUIET,
  'stash-safety': QUIET,
  'status-sync': {
    options: {
      roles: [
        {
          role: 'in_flight',
          status: 'In Progress',
        },
      ],
    },
    starts: [],
  },
  'stop-command': {
    options: {
      run: 'true',
    },
    starts: [],
  },
  toolchain: QUIET,
  'tracker-fields': QUIET,
  'work-saved': QUIET,
  'workspace-links': QUIET,
  'worktree-health': {
    options: {},
    starts: ['df', 'git'],
  },
};

/**
 * An external Policy's executable that allows every call it decides.
 */
const ALLOWING_POLICY = `cat > /dev/null; printf '{"protocol":1,"output":{"decision":{"_tag":"Allow"}}}'`;

/**
 * The git subcommands that only read a repository, which a built-in may run under `harness-kit explain`.
 */
const GIT_READS = ['check-ignore', 'diff', 'for-each-ref', 'log', 'ls-files', 'merge-base', 'remote get-url', 'rev-list', 'rev-parse', 'status', 'symbolic-ref', 'worktree list'];

/**
 * The calls every built-in is explained for in the given repository: a session start, a prompt, a Bash command that
 * stages, commits and pushes, before and after it ran, an edit before and after it ran, and both stops.
 */
const callsIn = (root: string): readonly HookInput[] => {
  const calls: readonly HookInput[] = [
    sessionStartIn(root),
    hookInputOf('UserPromptSubmit'),
    preToolUse('git add -A && git commit -m "fix: totals" && git push origin main'),
    hookInputOf('PostToolUse'),
    editIn(root, 'Edit', `${root}/src/total.ts`),
    postToolUseEdit(`${root}/src/total.ts`),
    hookInputOf('Stop'),
    hookInputOf('SubagentStop'),
  ];

  return Array.map(calls, (call) => {
    return {
      ...call,
      cwd: root,
    };
  });
};

/**
 * Every entry below the given folders, by path: the text of a file, the target of a link, nothing for a folder.
 */
const entriesBelow = Effect.fnUntraced(function* (folders: readonly string[]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const found = yield* Effect.forEach(
    folders,
    Effect.fnUntraced(function* (folder) {
      const names = yield* fileSystem.readDirectory(folder, {
        recursive: true,
      });

      return yield* Effect.forEach(
        Array.sort(names, Order.String),
        Effect.fnUntraced(function* (name) {
          const entry = path.join(folder, name);
          const info = yield* fileSystem.lstat(entry);

          if (info.type === 'SymbolicLink') {
            return Tuple.make(entry, `-> ${yield* fileSystem.readLink(entry)}`);
          }

          if (info.type === 'File') {
            return Tuple.make(entry, yield* fileSystem.readFileString(entry));
          }

          return Tuple.make(entry, '');
        }),
        {
          concurrency: 1,
        },
      );
    }),
    {
      concurrency: 1,
    },
  );

  return Record.fromEntries(Array.flatten(found));
});

/**
 * A committed git working copy with a source file, an untracked file and a configuration that names the given built-in
 * alone, beside a home folder and a temporary folder of its own.
 */
const builtInProject = Effect.fnUntraced(function* (name: BuiltInName) {
  const root = yield* temporaryDirectory({
    'harness-rules/style.md': 'Write short sentences.\n',
    'src/total.ts': 'export const total = 1;\n',
  });

  const guard = yield* fixtureExecutable(ALLOWING_POLICY);
  const home = yield* temporaryDirectory({});
  const temporary = yield* temporaryDirectory({});

  yield* git(root, ['init', '--quiet', '--initial-branch=main']);
  yield* commitAll(root, 'first', '2026-01-01T10:00:00Z');

  yield* writeFiles(root, {
    'harness.config.json': {
      adapters: {
        guard: {
          executable: guard.executable,
        },
      },
      policies: [
        {
          id: name,
          options: BUILT_INS[name].options,
          use: name,
        },
      ],
    },
    'notes.txt': 'untracked\n',
  });

  return {
    home,
    root,
    temporary,
  };
});

/**
 * What a command line a built-in started is: its program by name, and for git the whole line unless its subcommand is
 * one of {@link GIT_READS}.
 */
const startOf = (line: string) => {
  const [program = '', ...args] = String.split(line, ' ');

  if (program !== 'git') {
    return Array.lastNonEmpty(String.split(program, '/'));
  }

  const read = Array.findFirst(GIT_READS, (subcommand) => {
    return pipe(` ${Array.join(args, ' ')} `, String.includes(` ${subcommand} `));
  });

  return read._tag === 'Some' ? 'git' : line;
};

layer(SESSION_STATE_LAYER)('Explain command over every built-in Policy', (it) => {
  it.effect.each(Array.sort(Record.keys(BUILT_INS), Order.String))(
    '%s: explaining each kind of call writes no file and starts only what reads',
    (name) => {
      return Effect.gen(function* () {
        const { home, root, temporary } = yield* builtInProject(name);
        const { spawned, spawner } = yield* recordingSpawner;
        const before = yield* entriesBelow([root, home, temporary]);

        yield* Effect.forEach(
          callsIn(root),
          (call) => {
            return runHarnessKit(['explain'], hookPayloadOf(call));
          },
          {
            concurrency: 1,
            discard: true,
          },
        ).pipe(
          Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromUnknown({
              CLAUDE_PROJECT_DIR: root,
              HOME: home,
              TMPDIR: temporary,
            }),
          ),
        );

        const after = yield* entriesBelow([root, home, temporary]);
        const printed = globalThis.String(yield* TestConsole.logLines);
        const started = pipe(yield* spawned, Array.map(startOf), Array.dedupe, Array.sort(Order.String));

        assert.include(printed, `- ${name} `);
        assert.deepStrictEqual(after, before);
        assert.deepStrictEqual(started, BUILT_INS[name].starts);
      });
    },
    60_000,
  );
});
