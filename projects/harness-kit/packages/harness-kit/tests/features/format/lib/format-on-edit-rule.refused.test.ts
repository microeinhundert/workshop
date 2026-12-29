import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { git } from '@microeinhundert/git/testing';
import { forkUntilSleeping, inRealTime, writeFiles } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, FileSystem, Option, Schedule, String } from 'effect';
import { TestClock } from 'effect/testing';

import { dispatchHook } from '#src/features/hook/lib/hook-dispatch.ts';
import { bashAfter, bashBefore, editedIn, formatOutcome, formatProject, tidyProject } from '#tests/helpers/format-project.ts';
import { commitAll } from '#tests/helpers/git-repositories.ts';
import { projectPolicies } from '#tests/helpers/protected-project.ts';
import { loggedCalls, writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A formatter that cannot parse its file: it writes the given lines on standard error and exits with 2.
 */
const refusing = (lines: number) => {
  return unindent`
    #!/bin/sh
    i=1
    while [ "$i" -le ${lines} ]; do
      echo "line $i: cannot parse" >&2
      i=$((i+1))
    done
    exit 2
  `;
};

/**
 * A committed git working copy with `shellWrites` whose `tidy` formatter is the given
 * script, in which the Bash call `generate` has started and written five files.
 */
const generatedProject = Effect.fnUntraced(function* (tidy: string) {
  const project = yield* formatProject(
    {
      policies: [
        {
          id: 'format',
          options: {
            formatters: [
              {
                glob: '**/*.ts',
                run: ['tidy', '{file}'],
              },
            ],
            shellWrites: true,
          },
          use: 'format-on-edit',
        },
      ],
    },
    {
      files: {
        'readme.md': '',
      },
      onPath: ['tidy'],
    },
  );

  yield* git(project.root, ['init', '--quiet']);
  yield* commitAll(project.root, 'first', '2026-01-01T10:00:00Z');
  yield* writeProgram(project, 'tidy', tidy);
  yield* formatOutcome(project, bashBefore(project.root, 'generate'));

  yield* writeFiles(project.root, {
    'a.ts': '',
    'b.ts': '',
    'c.ts': '',
    'd.ts': '',
    'e.ts': '',
  });

  return project;
});

layer(SESSION_STATE_LAYER)('format-on-edit with a formatter that refuses the file', (it) => {
  it.effect("tells the agent, with the file, the exit code and the formatter's output, and the edit stands", () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const project = yield* tidyProject();

      yield* writeFiles(project.root, {
        'src/app.ts': 'const = ;',
      });

      yield* writeProgram(
        project,
        'tidy',
        unindent`
          #!/bin/sh
          echo 'app.ts:1:7 unexpected token'
          echo 'could not format 1 file' >&2
          exit 2
        `,
      );

      const outcome = yield* formatOutcome(project, editedIn(project.root, 'src/app.ts'));
      const text = yield* fileSystem.readFileString(`${project.root}/src/app.ts`);

      assert.deepStrictEqual(outcome.verdict, {
        context: Option.some(
          unindent`
            format-on-edit: tidy exited with code 2 on \`src/app.ts\`, so the file may not be formatted. The edit stands. What tidy wrote:

            app.ts:1:7 unexpected token
            could not format 1 file
          `,
        ),
        denial: Option.none(),
        question: Option.none(),
        stopBlock: Option.none(),
      });

      assert.deepStrictEqual([outcome.stderr, text], [[], 'const = ;']);
    });
  });

  it.effect('says so where the formatter wrote nothing', () => {
    return Effect.gen(function* () {
      const project = yield* tidyProject();

      yield* writeProgram(project, 'tidy', '#!/bin/sh\nexit 3\n');

      const outcome = yield* formatOutcome(project, editedIn(project.root, 'app.ts'));

      assert.deepStrictEqual(outcome.verdict.context, Option.some('format-on-edit: tidy exited with code 3 on `app.ts`, so the file may not be formatted. The edit stands. tidy wrote nothing.'));
    });
  });

  it.effect("shows no more than the first lines of a formatter's output, and how many it leaves out", () => {
    return Effect.gen(function* () {
      const project = yield* tidyProject();

      yield* writeProgram(project, 'tidy', refusing(40));

      const outcome = yield* formatOutcome(project, editedIn(project.root, 'app.ts'));
      const context = yield* Effect.fromOption(outcome.verdict.context);

      assert.include(context, 'line 9: cannot parse\n(31 further lines hidden)');
      assert.notInclude(context, 'line 10: cannot parse');
    });
  });

  it.effect('says nothing of what a formatter that exits with 0 wrote', () => {
    return Effect.gen(function* () {
      const project = yield* tidyProject();

      yield* writeProgram(project, 'tidy', "#!/bin/sh\necho 'a warning' >&2\n");

      const outcome = yield* formatOutcome(project, editedIn(project.root, 'app.ts'));

      assert.deepStrictEqual([outcome.verdict.context, outcome.stderr], [Option.none(), []]);
    });
  });

  it.effect('tells the agent of the first files a formatter refused after a Bash call, and how many more there are', () => {
    return Effect.gen(function* () {
      const project = yield* generatedProject(refusing(1));
      const outcome = yield* formatOutcome(project, bashAfter(project.root, 'generate'));
      const context = yield* Effect.fromOption(outcome.verdict.context);

      const named = Array.map(['a.ts', 'b.ts', 'c.ts', 'd.ts', 'e.ts'], (file) => {
        return String.includes(context, `exited with code 2 on \`${file}\``);
      });

      assert.deepStrictEqual(named, [true, true, true, false, false]);
      assert.include(context, 'format-on-edit: 2 more files may not be formatted either: `d.ts`, `e.ts`.');
    });
  });

  it.effect("tells the agent of the files refused by then when the Policy's timeout ends the formatting", () => {
    return Effect.gen(function* () {
      const project = yield* generatedProject('');

      // The fifth file starts once the first of the four at a time has
      // ended, so its line in the log says that the refusal is known.
      yield* writeProgram(
        project,
        'tidy',
        unindent`
          #!/bin/sh
          case "$1" in
            */a.ts) exit 2 ;;
          esac
          echo "$1" >> '${project.log}'
          exec /bin/sleep 60
        `,
      );

      const { policies } = yield* projectPolicies(project, project.variables);

      const hurried = Array.map(policies, (policy) => {
        return {
          ...policy,
          timeout: Duration.seconds(5),
        };
      });

      const formatting = yield* forkUntilSleeping(dispatchHook(hurried, bashAfter(project.root, 'generate')), Duration.seconds(5));

      yield* loggedCalls(project.log).pipe(
        Effect.repeat({
          schedule: Schedule.spaced(Duration.millis(20)),
          until: Array.some(String.endsWith('e.ts')),
        }),
        inRealTime('the start of the fifth formatter', Duration.seconds(20)),
      );

      yield* TestClock.adjust(Duration.seconds(5));

      const { context } = yield* Fiber.join(formatting);

      assert.deepStrictEqual(context, Option.some('format-on-edit: tidy exited with code 2 on `a.ts`, so the file may not be formatted. The edit stands. tidy wrote nothing.'));
    });
  });
});
