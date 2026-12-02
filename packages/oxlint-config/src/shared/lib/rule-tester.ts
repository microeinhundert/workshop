import { Array, pipe, Predicate, Record, String } from 'effect';
import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { assert } from 'vite-plus/test';

/**
 * The arguments of `RuleTester.run`.
 */
type RunArguments = Parameters<RuleTester['run']>;

/**
 * One expected error of an invalid case: a message, a pattern or an object.
 */
type ErrorEntry = Exclude<RuleTester.InvalidTestCase['errors'], number>[number];

/**
 * The messages of a rule by their `messageId`.
 */
type Messages = { readonly [Key in string]: string };

/**
 * The names of the `{{ name }}` placeholders in a message.
 */
const placeholdersOf = (message: string): readonly string[] => {
  return pipe(
    message,
    String.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/gu),
    Array.fromIterable,
    Array.map(([, name]) => {
      return name ?? '';
    }),
  );
};

/**
 * What an expected error's `data` gives that its message has no placeholder for, as a sentence; none for an error that gives no data.
 */
const unusedDataOf = (messages: Messages, entry: ErrorEntry): readonly string[] => {
  if (Predicate.isString(entry) || Predicate.isRegExp(entry) || Predicate.isUndefined(entry.data) || Predicate.isUndefined(entry.messageId)) {
    return [];
  }

  const placeholders = placeholdersOf(messages[entry.messageId] ?? '');

  const unused = Array.filter(Record.keys(entry.data), (key) => {
    return !Array.contains(placeholders, key);
  });

  if (!Array.isReadonlyArrayNonEmpty(unused)) {
    return [];
  }

  return [`The expected error with messageId '${entry.messageId}' gives data the message has no placeholder for: ${Array.join(unused, ', ')}.`];
};

/**
 * The expected errors whose `data` has a key that its message has no placeholder for, as sentences. The RuleTester compares the message it rebuilds from `data` with the reported one, so such a key
 * changes nothing and a wrong value passes unnoticed.
 */
export const unusedExpectedData = (rule: RunArguments[1], tests: RunArguments[2]): readonly string[] => {
  const messages: Messages = rule.meta?.messages ?? {};

  return Array.flatMap(tests.invalid, (testCase) => {
    if (Predicate.isNumber(testCase.errors)) {
      return [];
    }

    return Array.flatMap(testCase.errors, (entry) => {
      return unusedDataOf(messages, entry);
    });
  });
};

/**
 * A RuleTester that registers a failing test, instead of the rule's cases, for an expected error whose `data` its message does not use ({@link unusedExpectedData}).
 */
const checked = (tester: RuleTester): Pick<RuleTester, 'run'> => {
  return {
    run: (ruleName, rule, tests) => {
      const problems = unusedExpectedData(rule, tests);

      if (!Array.isReadonlyArrayNonEmpty(problems)) {
        tester.run(ruleName, rule, tests);

        return;
      }

      RuleTester.describe(ruleName, () => {
        RuleTester.it('expects only data its message uses', () => {
          assert.fail(Array.join(problems, '\n'));
        });
      });
    },
  };
};

/**
 * Runs Oxlint rule cases as Vitest tests (RuleTester picks up the global `describe` and `it` that `test.globals` installs), parsing every case as a TypeScript module with the ECMAScript globals,
 * as the Studio sources are linted. An expected error whose `data` the message does not use fails.
 */
export const ruleTester = checked(
  new RuleTester({
    languageOptions: {
      env: {
        builtin: true,
      },
      parserOptions: {
        lang: 'ts',
      },
      sourceType: 'module',
    },
  }),
);

/**
 * Runs Oxlint rule cases as Vitest tests with the default parser options, which read cases as JavaScript. An expected error whose `data` the message does not use fails.
 */
export const scriptRuleTester = checked(new RuleTester());
