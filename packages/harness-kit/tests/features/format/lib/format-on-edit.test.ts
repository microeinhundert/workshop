import { assert, layer } from '@effect/vitest';
import { unindent } from '@studio/effect-kit';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Function, Option, Result } from 'effect';
import { TestClock } from 'effect/testing';

import { FORMAT_ON_EDIT } from '#src/features/format/lib/format-on-edit.ts';
import { afterEdit, editedIn, formatConfig, formatOutcome, formatProject, writeProgram } from '#tests/helpers/format-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration that formats every file with `tidy` from `PATH`, with the given deadline.
 */
const tidyConfig = (deadlineMillis = 10_000) => {
  return {
    policies: [
      {
        id: 'format',
        options: {
          deadlineMillis,
          formatters: [
            {
              glob: '**/*',
              run: ['tidy', '{file}'],
            },
          ],
        },
        use: 'format-on-edit',
      },
    ],
  };
};

/**
 * A project formatted by `tidy`, which is on `PATH` and holds `app.ts`.
 */
const tidyProject = (deadlineMillis?: number) => {
  return formatProject(tidyConfig(deadlineMillis), {
    files: {
      'app.ts': '',
    },
    onPath: ['tidy'],
  });
};

layer(SESSION_STATE_LAYER)('format-on-edit', (it) => {
  it.effect('a file outside the repository is left alone without a word', () => {
    return Effect.gen(function* () {
      const outside = yield* temporaryDirectory({
        'tool.ts': '',
      });

      const project = yield* tidyProject();
      const outcome = yield* formatOutcome(project, editedIn(project.root, `${outside}/tool.ts`));

      assert.deepStrictEqual([outcome.calls, outcome.stderr], [[], []]);
    });
  });

  it.effect('a link inside the repository to a file outside it is left alone', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const outside = yield* temporaryDirectory({
        'tool.ts': '',
      });

      const project = yield* tidyProject();

      yield* fileSystem.symlink(`${outside}/tool.ts`, `${project.root}/tool.ts`);

      const outcome = yield* formatOutcome(project, editedIn(project.root, 'tool.ts'));

      assert.deepStrictEqual([outcome.calls, outcome.stderr], [[], []]);
    });
  });

  it.effect('an absent path, an empty one or a folder is left alone without a word', () => {
    return Effect.gen(function* () {
      const project = yield* tidyProject();

      yield* formatOutcome(project, editedIn(project.root, 'missing.ts'));
      yield* formatOutcome(project, editedIn(project.root, ''));

      const outcome = yield* formatOutcome(project, editedIn(project.root, '.git'));

      assert.deepStrictEqual([outcome.calls, outcome.stderr], [[], []]);
    });
  });

  it.effect('the first formatter that takes the file runs and no other', () => {
    return Effect.gen(function* () {
      const config = formatConfig([
        {
          glob: '**/*.md',
          run: ['first', '{file}'],
        },
        {
          glob: ['**/*.ts', '**/*.tsx'],
          run: ['second', '--file={file}'],
        },
        {
          glob: '**/*',
          run: ['third', '{file}'],
        },
      ]);

      const outcome = yield* afterEdit(
        config,
        {
          files: {
            'src/app.tsx': '',
          },
          onPath: ['first', 'second', 'third'],
        },
        'src/app.tsx',
      );

      assert.deepStrictEqual(outcome.calls, [`second in ${outcome.root}: --file=${outcome.root}/src/app.tsx`]);
    });
  });

  it.effect('a written-out formatter puts its wrapIf prefix before the command only where the file is', () => {
    return Effect.gen(function* () {
      const config = formatConfig([
        {
          glob: '**/*.py',
          run: ['ruff', 'format', '{file}'],
          wrapIf: {
            file: 'uv.lock',
            prefix: ['uv', 'run'],
          },
        },
      ]);

      const locked = yield* afterEdit(
        config,
        {
          files: {
            'app.py': '',
            'uv.lock': '',
          },
          onPath: ['uv', 'ruff'],
        },
        'app.py',
      );

      const unlocked = yield* afterEdit(
        config,
        {
          files: {
            'app.py': '',
          },
          onPath: ['uv', 'ruff'],
        },
        'app.py',
      );

      assert.deepStrictEqual([locked.calls, unlocked.calls], [[`uv in ${locked.root}: run ruff format ${locked.root}/app.py`], [`ruff in ${unlocked.root}: format ${unlocked.root}/app.py`]]);
    });
  });

  it.effect('a formatter that fails is ignored: the call is allowed and nothing is written', () => {
    return Effect.gen(function* () {
      const project = yield* tidyProject();

      yield* writeProgram(
        project,
        'tidy',
        unindent`
          #!/bin/sh
          echo 'cannot parse' >&2
          exit 1
        `,
      );

      const outcome = yield* formatOutcome(project, editedIn(project.root, 'app.ts'));

      assert.deepStrictEqual(outcome.stderr, []);
      assert.isTrue(Option.isNone(outcome.verdict.denial) && Option.isNone(outcome.verdict.stopBlock));
    });
  });

  it.effect('a formatter that cannot be started is noted', () => {
    return Effect.gen(function* () {
      const project = yield* tidyProject();

      yield* writeProgram(project, 'tidy', '#!/no/such/interpreter\n');

      const outcome = yield* formatOutcome(project, editedIn(project.root, 'app.ts'));

      assert.lengthOf(outcome.stderr, 1);
      assert.include(outcome.stderr[0], 'format-on-edit: tidy could not be run, so the edited file was not formatted');
    });
  });

  it.effect('a formatter that outlasts its deadline is stopped and noted', () => {
    return Effect.gen(function* () {
      const project = yield* tidyProject(200);

      yield* writeProgram(
        project,
        'tidy',
        unindent`
          #!/bin/sh
          exec /bin/sleep 5
        `,
      );

      const outcome = yield* formatOutcome(project, editedIn(project.root, 'app.ts')).pipe(TestClock.withLive);

      assert.deepStrictEqual(outcome.stderr, ['format-on-edit: tidy did not finish within 200ms and was stopped; the edited file may be formatted in part.']);
    });
  });

  it('a configuration refuses a formatter whose command has no {file}, so it never formats the whole repository', () => {
    const rule = FORMAT_ON_EDIT.requireRule({
      formatters: [
        {
          glob: '**/*',
          run: ['node_modules/.bin/prettier', '--write', '.'],
        },
      ],
    });

    const message = Result.match(rule, {
      onFailure: (error) => {
        return error.message;
      },
      onSuccess: Function.constant('decoded'),
    });

    assert.include(message, 'has no word with {file}');
  });
});
