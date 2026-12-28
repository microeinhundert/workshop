import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { type FileTree, writeFiles } from '@microeinhundert/test-kit';
import { Effect, type Schema, String } from 'effect';

import { GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { lintConfig, lintProject, lintStop } from '#tests/helpers/lint-project.ts';
import { writeProgram } from '#tests/helpers/recorded-programs.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A stand-in program: where it lies in the project or, for a bare name, on `PATH`, what it says and what it exits with.
 */
interface EndingProgram {
  readonly exitCode: number;
  readonly name: string;
  readonly says: string;
}

/**
 * What a stop answers after the given changes in a project of one linter, whose program ends as given.
 */
const answerOf = Effect.fnUntraced(function* (linter: Schema.Json, { exitCode, name, says }: EndingProgram, files: FileTree) {
  const project = yield* lintProject(
    lintConfig({
      linters: [linter],
    }),
    {
      '.gitignore': 'node_modules/\n',
      'node_modules/.bin/.keep': '',
    },
  );

  yield* writeProgram(
    {
      bin: String.includes(name, '/') ? project.root : project.bin,
    },
    name,
    `#!/bin/sh\necho "${says}" >&2\nexit ${exitCode}\n`,
  );
  yield* writeFiles(project.root, files);

  const { blocked } = yield* lintStop(project);

  return String.replaceAll(blocked, project.root, '<root>');
});

layer(SESSION_STATE_LAYER)('what the exit code of a linter says', (it) => {
  it.effect(
    'an ESLint that refuses its command blocks the stop as a linter that could not run, with its own words, and asks for no fix of the files',
    () => {
      return Effect.gen(function* () {
        const blocked = yield* answerOf(
          {
            preset: 'eslint',
          },
          {
            exitCode: 2,
            name: 'node_modules/.bin/eslint',
            says: "Invalid option '--warn-ignored' - perhaps you meant '--ignore'?",
          },
          {
            'src/app.js': '',
          },
        );

        assert.strictEqual(
          blocked,
          unindent`
            \`node_modules/.bin/eslint --no-warn-ignored src/app.js\` could not run (exit 2), so the changed files it takes were not linted.

            Invalid option '--warn-ignored' - perhaps you meant '--ignore'?

            The full output is in <root>/.git/harness-kit/session-1/stop-output/lint.log.
            Fix: Make every linter run in <root>, then end the turn again, which lints the changed files again.
          `,
        );
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'a Bundler that lacks the gem of a preset blocks the stop as a linter that could not run, and the offenses of that gem as findings',
    () => {
      return Effect.gen(function* () {
        const rubocop = {
          preset: 'rubocop',
        };

        const files = {
          '.rubocop.yml': 'AllCops: {}\n',
          'app/user.rb': '',
          'Gemfile.lock': 'GEM\n',
        };

        const uninstalled = yield* answerOf(
          rubocop,
          {
            exitCode: 7,
            name: 'bundle',
            says: 'Could not find rubocop-1.93.0 in locally installed gems',
          },
          files,
        );

        const offending = yield* answerOf(
          rubocop,
          {
            exitCode: 1,
            name: 'bundle',
            says: 'app/user.rb:1:1: C: Style/Documentation: Missing top-level documentation comment for class User.',
          },
          files,
        );

        assert.include(uninstalled, '`bundle exec rubocop --force-exclusion app/user.rb` could not run (exit 7), so the changed files it takes were not linted.\n\nCould not find rubocop-1.93.0');
        assert.include(uninstalled, 'Fix: Make every linter run in <root>');
        assert.include(offending, '`bundle exec rubocop --force-exclusion app/user.rb` failed (exit 1). Fix these issues:\n\napp/user.rb:1:1');
        assert.include(offending, 'Fix: Fix these issues in <root>');
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect.each([
    {
      answer: 'failed (exit 2). Fix these issues:',
      exitCode: 2,
      name: 'the code it names for its findings as findings',
      named: {
        findingsExitCode: 2,
      },
    },
    {
      answer: 'failed (exit 3). Fix these issues:',
      exitCode: 3,
      name: 'each of several codes it names for its findings as findings',
      named: {
        findingsExitCode: [2, 3],
      },
    },
    {
      answer: 'could not run (exit 78), so the changed files it takes were not linted.',
      exitCode: 78,
      name: 'any code but those it names for its findings as a linter that could not run',
      named: {
        findingsExitCode: 2,
      },
    },
    {
      answer: 'failed (exit 78). Fix these issues:',
      exitCode: 78,
      name: 'every code as findings where it names none',
      named: {},
    },
  ])(
    'a linter written out has $name',
    ({ answer, exitCode, named }) => {
      return Effect.gen(function* () {
        const blocked = yield* answerOf(
          {
            glob: '**/*.css',
            run: ['stylelint', '{files}'],
            ...named,
          },
          {
            exitCode,
            name: 'stylelint',
            says: 'what stylelint says',
          },
          {
            'src/app.css': '',
          },
        );

        assert.include(blocked, `\`stylelint src/app.css\` ${answer}`);
      });
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
