import { assert, describe, it } from '@effect/vitest';
import { Array, Option, pipe, String } from 'effect';

import { foldFindings } from '#src/features/lint/model/finding-folding.ts';
import type { FindingReaderName } from '#src/features/lint/model/finding-readers.ts';
import { limitOutput } from '#src/features/scoped-check/model/output-limit.ts';
import { NOTES_ONE_INVOCATION, NOTES_SECOND_INVOCATION, ONE_INVOCATION, TWO_INVOCATIONS, TWO_PATHS, TWO_PATHS_ONCE } from '#tests/helpers/clang-tidy-output.ts';

/**
 * The given lines as one output text.
 */
const outputOf = (lines: readonly string[]) => {
  return `${Array.join(lines, '\n')}\n`;
};

/**
 * An output as the agent reads it from a linter with the given finding shape, within the default limits.
 */
const shownWith = (findings: Option.Option<FindingReaderName>, output: string) => {
  return limitOutput(output, foldFindings(findings), {
    maxLineChars: 300,
    maxLines: 120,
  });
};

/**
 * An output of the TypeScript compiler as the agent reads it.
 */
const shownTsc = (lines: readonly string[]) => {
  return shownWith(Option.some('tsc'), outputOf(lines));
};

/**
 * An output of clang-tidy as the agent reads it.
 */
const shownClangTidy = (output: string) => {
  return Array.join(shownWith(Option.some('clang-tidy'), output).lines, '\n');
};

/**
 * Every line of an output behind the prefix a task runner writes for the given task.
 */
const behindTask = (task: string, output: string) => {
  return pipe(
    String.split(output, '\n'),
    Array.map((line) => {
      return `${task}: ${line}`;
    }),
    Array.join('\n'),
  );
};

describe('foldFindings', () => {
  describe('with the finding shape tsc', () => {
    it('a 5000-character diagnostic repeated 9 times is cut and listed once', () => {
      const message = pipe('x', String.repeat(5000));

      const lines = Array.makeBy(9, (index) => {
        return `src/form.ts(${index + 1},3): error TS2322: ${message}`;
      });

      const shown = shownTsc(lines);

      assert.strictEqual(shown.lines.length, 1);
      assert.include(Array.join(shown.lines, '\n'), '... [4732 more characters cut] [+8 more locations, same message]');
      assert.isTrue(shown.shortened);
    });

    it('distinct diagnostics all survive', () => {
      const lines = ['src/a.ts(1,1): error TS2322: Type A is wrong.', 'src/b.ts(2,2): error TS2339: Property b is missing.'];
      const shown = shownTsc(lines);

      assert.deepStrictEqual(shown.lines, lines);
      assert.isFalse(shown.shortened);
    });

    it('17 locations of one tsc message collapse with a count, behind a turbo prefix and with their continuation lines', () => {
      const lines = Array.flatMap(Array.range(1, 17), (line) => {
        return [`web:lint: src/form.ts(${line},5): error TS2345: Argument is not assignable.`, 'web:lint:   The expected type comes from here.'];
      });

      const shown = shownTsc(lines);

      assert.deepStrictEqual(shown.lines, ['web:lint: src/form.ts(1,5): error TS2345: Argument is not assignable. [+16 more locations, same message]', 'web:lint:   The expected type comes from here.']);
      assert.isTrue(shown.shortened);
    });

    it('a message two tasks report is one, and a line of the other task between a repeat and its continuation is kept', () => {
      const shown = shownTsc([
        'web:lint: src/form.ts(1,5): error TS2345: Argument is not assignable.',
        'web:lint:   The expected type comes from here.',
        'api:lint: src/form.ts(1,5): error TS2345: Argument is not assignable.',
        'web:lint:   And from there.',
        'api:lint:   The expected type comes from here.',
      ]);

      assert.deepStrictEqual(shown.lines, ['web:lint: src/form.ts(1,5): error TS2345: Argument is not assignable. [+1 more locations, same message]', 'web:lint:   The expected type comes from here.', 'web:lint:   And from there.']);
    });

    it('identical stylish lines under different headings all survive', () => {
      const lines = ['/work/a.ts', '  1:1  error  Unexpected console statement  no-console', '/work/b.ts', '  1:1  error  Unexpected console statement  no-console'];

      assert.deepStrictEqual(shownTsc(lines).lines, lines);
    });
  });

  describe('with the finding shape clang-tidy', () => {
    it.each([
      {
        name: 'two invocations report',
        once: ONE_INVOCATION,
        output: TWO_INVOCATIONS,
      },
      {
        name: 'one invocation reaches by two relative paths',
        once: TWO_PATHS_ONCE,
        output: TWO_PATHS,
      },
      {
        name: 'the second unit explains with notes of its own',
        once: NOTES_ONE_INVOCATION,
        output: `${NOTES_ONE_INVOCATION}\n${NOTES_SECOND_INVOCATION}`,
      },
    ])('a header’s finding that $name is shown once, with the lines and notes of the first', ({ once, output }) => {
      assert.strictEqual(shownClangTidy(output), once);
    });

    it('findings of one text at two places, in one file or in two, are all shown', () => {
      assert.strictEqual(shownClangTidy(ONE_INVOCATION), ONE_INVOCATION);
      assert.strictEqual(shownClangTidy(NOTES_ONE_INVOCATION), NOTES_ONE_INVOCATION);
    });

    it('what clang-tidy says beside its findings is kept, also right after a repeat', () => {
      const said = ['[1/2] Processing file /work/src/first.cpp.', '[2/2] Processing file /work/src/second.cpp.', 'Error while processing /work/src/second.cpp.', 'Error while processing /work/src/second.cpp.'];

      assert.strictEqual(shownClangTidy(outputOf([TWO_PATHS, ...said])), Array.join([TWO_PATHS_ONCE, ...said], '\n'));
    });

    it('a repeat behind a task prefix is folded, and the same path in the folders of two tasks is two findings', () => {
      const native = behindTask('native:lint', TWO_INVOCATIONS);
      const stage = behindTask('stage:lint', TWO_INVOCATIONS);

      assert.strictEqual(shownClangTidy(`${native}\n${stage}`), `${behindTask('native:lint', ONE_INVOCATION)}\n${behindTask('stage:lint', ONE_INVOCATION)}`);
    });
  });

  describe('with no finding shape', () => {
    it('every line is shown, repeated or not', () => {
      const lines = ['src/a.ts(1,1): error TS2322: Same.', 'src/a.ts(2,1): error TS2322: Same.', TWO_INVOCATIONS];
      const shown = shownWith(Option.none(), outputOf(lines));

      assert.strictEqual(Array.join(shown.lines, '\n'), Array.join(lines, '\n'));
      assert.isFalse(shown.shortened);
    });
  });
});
