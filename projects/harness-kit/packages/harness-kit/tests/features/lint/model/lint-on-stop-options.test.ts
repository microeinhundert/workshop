import { assert, describe, it } from '@effect/vitest';
import { Function, Result, type Schema } from 'effect';

import { LINT_ON_STOP } from '#src/features/lint/lib/lint-on-stop-constructor.ts';

/**
 * What the configuration says of the given linters: why it refuses them, or that it takes them.
 */
const answerToAll = (linters: Schema.Json) => {
  const rule = LINT_ON_STOP.requireRule({
    linters,
  });

  return Result.match(rule, {
    onFailure: ({ message }) => {
      return message;
    },
    onSuccess: Function.constant('taken'),
  });
};

/**
 * What the configuration says of a linter with the given command.
 */
const answerTo = (run: readonly string[]) => {
  return answerToAll([
    {
      glob: '**/*.ts',
      run,
    },
  ]);
};

describe('the options of lint-on-stop', () => {
  it('a configuration takes a linter with {files} as an argument of its own, and one that names no files', () => {
    assert.strictEqual(answerTo(['tidy', '{files}']), 'taken');
    assert.strictEqual(answerTo(['tidy', '.']), 'taken');
  });

  it.each([
    {
      name: 'inside a longer argument',
      run: ['tidy', '--files={files}'],
    },
    {
      name: 'as the program',
      run: ['{files}', '--fix'],
    },
  ])('a configuration refuses {files} $name, where it would never be filled', ({ run }) => {
    assert.include(answerTo(run), 'has {files} as its program or inside a word');
  });

  it('a configuration takes a preset beside a linter it writes out, and refuses a name the kit does not know', () => {
    const custom = {
      glob: '**/*.ts',
      run: ['tidy', '{files}'],
    };

    assert.strictEqual(
      answerToAll([
        custom,
        {
          preset: 'clang-tidy',
        },
      ]),
      'taken',
    );
    assert.include(
      answerToAll([
        {
          preset: 'clang-tidi',
        },
      ]),
      '"clang-tidy"',
    );
  });

  it.each([
    {
      findingsExitCode: 0,
    },
    {
      findingsExitCode: 256,
    },
    {
      findingsExitCode: 1.5,
    },
    {
      findingsExitCode: [],
    },
  ])('a configuration refuses $findingsExitCode as the exit code of findings, which no program that found something ends with', ({ findingsExitCode }) => {
    assert.include(
      answerToAll([
        {
          findingsExitCode,
          glob: '**/*.ts',
          run: ['tidy', '{files}'],
        },
      ]),
      'findingsExitCode',
    );
  });

  it('a configuration refuses an empty list of linters', () => {
    assert.include(answerToAll([]), 'linters');
  });
});
