import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { recordingSpawner, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Effect, FileSystem, Inspectable, Match, Option, Order, Path, pipe, Record, String, Tuple } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { hookInputOf, hookPayloadOf, postToolUseEdit, preToolUse, sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { EXPLAINED_BUILT_INS, type ExplainedBuiltIn } from '#tests/helpers/explained-built-ins.ts';
import { fixtureExecutable } from '#tests/helpers/fixture-executables.ts';
import { commitAll } from '#tests/helpers/git-repositories.ts';
import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';
import { editIn } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * An external Policy's executable that allows every call it decides.
 */
const ALLOWING_POLICY = `cat > /dev/null; printf '{"protocol":1,"output":{"decision":{"_tag":"Allow"}}}'`;

/**
 * The git subcommands that only read a repository, which a built-in may run under `harness-kit explain`.
 */
const GIT_READS = ['check-ignore', 'diff', 'for-each-ref', 'log', 'ls-files', 'merge-base', 'remote get-url', 'rev-list', 'rev-parse', 'status', 'symbolic-ref', 'worktree list'];

/**
 * The calls every built-in is explained for in the given repository: a session
 * start, a prompt, a Bash command that stages, commits and pushes, before and
 * after it ran, one that failed, an edit before and after it ran, and both stops.
 */
const callsIn = (root: string): readonly HookInput[] => {
  const calls: readonly HookInput[] = [
    sessionStartIn(root),
    hookInputOf('UserPromptSubmit'),
    preToolUse('git add -A && git commit -m "fix: totals" && git push origin main'),
    hookInputOf('PostToolUse'),
    hookInputOf('PostToolUseFailure'),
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

          const text = yield* Match.value(info.type).pipe(
            Match.when('SymbolicLink', () => {
              return Effect.map(fileSystem.readLink(entry), (target) => {
                return `-> ${target}`;
              });
            }),
            Match.when('File', () => {
              return fileSystem.readFileString(entry);
            }),
            Match.orElse(() => {
              return Effect.succeed('');
            }),
          );

          return Tuple.make(entry, text);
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
const builtInProject = Effect.fnUntraced(function* ({ name, options }: ExplainedBuiltIn) {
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
          options,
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
 * What a command line a built-in started is: its program by name, and for
 * git the whole line unless its subcommand is one of {@link GIT_READS}.
 */
const startOf = (line: string) => {
  const words = String.split(line, ' ');
  const program = Array.headNonEmpty(words);
  const args = Array.tailNonEmpty(words);

  if (program !== 'git') {
    return Array.lastNonEmpty(String.split(program, '/'));
  }

  const read = Array.findFirst(GIT_READS, (subcommand) => {
    return pipe(` ${Array.join(args, ' ')} `, String.includes(` ${subcommand} `));
  });

  if (Option.isNone(read)) {
    return line;
  }

  return 'git';
};

/**
 * How `explain` starts the line of the Policies that did not run for the call.
 */
const NOT_RUN = 'Not run: ';

/**
 * The Policies a line of `explain` names as not run for the call; none for any other line.
 */
const notRunNames = (line: string): readonly string[] => {
  if (!pipe(line, String.startsWith(NOT_RUN))) {
    return [];
  }

  return pipe(line, String.slice(NOT_RUN.length), String.split(', '));
};

/**
 * Whether a line of `explain` lists the built-in: as a Policy that ran, or among those
 * that did not run for the call, as the rules Policy, which only `settings sync` runs.
 */
const listsBuiltIn = (name: string) => {
  return (line: string): boolean => {
    return pipe(line, String.startsWith(`- ${name} `)) || Array.contains(notRunNames(line), name);
  };
};

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Explain command over every built-in Policy', (it) => {
  it('has a case for every built-in Policy', () => {
    const cases = Array.map(EXPLAINED_BUILT_INS, (builtIn) => {
      return builtIn.name;
    });

    const builtIns = Array.map(BUILT_IN_CONSTRUCTORS, (constructor) => {
      return constructor.name;
    });

    assert.deepStrictEqual(cases, Array.sort(builtIns, Order.String));
  });

  it.effect.each(EXPLAINED_BUILT_INS)(
    '$name: explaining each kind of call writes no file and starts only what reads',
    (builtIn) => {
      return Effect.gen(function* () {
        const { home, root, temporary } = yield* builtInProject(builtIn);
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
        const lines = yield* TestConsole.logLines;
        const lineStarts = yield* spawned;
        const started = pipe(lineStarts, Array.map(startOf), Array.dedupe, Array.sort(Order.String));

        const printed = Array.map(lines, (line) => {
          return Inspectable.toStringUnknown(line);
        });

        assert.isTrue(Array.some(printed, listsBuiltIn(builtIn.name)));
        assert.deepStrictEqual(after, before);
        assert.deepStrictEqual(started, builtIn.starts);
      });
    },
    60_000,
  );
});
