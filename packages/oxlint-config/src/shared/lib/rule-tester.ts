import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Array, Option, pipe, Predicate, Record, String } from 'effect';
import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { assert } from 'vite-plus/test';

import { missingEffectImports, undeclaredEffectNames } from './effect/case-imports.ts';
import { unknownEffectMembers } from './effect/effect-member-names.ts';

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
 * What an expected error's `data` gives that its message has no placeholder for, as a sentence; none for an error that
 * gives no data.
 */
const unusedDataOf = (messages: Messages, entry: ErrorEntry): readonly string[] => {
  if (Predicate.isString(entry) || Predicate.isRegExp(entry) || Predicate.isUndefined(entry.data) || Predicate.isUndefined(entry.messageId)) {
    return [];
  }

  const placeholders = placeholdersOf(messages[entry.messageId] ?? '');

  const unused = Array.difference(Record.keys(entry.data), placeholders);

  if (!Array.isReadonlyArrayNonEmpty(unused)) {
    return [];
  }

  return [`The expected error with messageId '${entry.messageId}' gives data the message has no placeholder for: ${Array.join(unused, ', ')}.`];
};

/**
 * The expected errors whose `data` has a key that its message has no placeholder for, as sentences. The RuleTester
 * compares the message it rebuilds from `data` with the reported one, so such a key changes nothing and a wrong value
 * passes unnoticed.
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
 * The text of a house rule's module, `src/app/lint/<rule>.ts` for the rule `house/<rule>` (or `<rule>`); empty for a
 * rule of another plugin, whose module is elsewhere.
 */
const houseRuleSource = (ruleName: string): string => {
  const file = join(import.meta.dirname, '..', '..', 'app', 'lint', `${pipe(ruleName, String.replace('house/', ''))}.ts`);

  if (!existsSync(file)) {
    return '';
  }

  return readFileSync(file, 'utf8');
};

/**
 * The sentences that say which Effect members a rule's module quotes that Effect does not export.
 */
const unknownMemberProblems = (source: string): readonly string[] => {
  return Array.map(unknownEffectMembers(source), (name) => {
    return `The rule names \`${name}\`, which the installed Effect does not export.`;
  });
};

/**
 * The name of a house rule, which its suite's name starts with.
 */
const HOUSE_RULE_NAME = /^house\/[\da-z-]+/u;

/**
 * The sentence that says how to name a suite of a house rule that adds something to the rule's name, as one of several
 * suites of a split rule might (`house/no-loops: arrays`); none for any other suite.
 */
const suiteNameProblems = (suiteName: string): readonly string[] => {
  return pipe(
    String.match(suiteName, HOUSE_RULE_NAME),
    Option.flatMap(Array.head),
    Option.filter((name) => {
      return name !== suiteName;
    }),
    Option.map((name) => {
      return `The suite '${suiteName}' is named after no rule. Name it '${name}', as every suite of the rule: the name of its file, or of a case, says which part it tests.`;
    }),
    Option.toArray,
  );
};

/**
 * How a failing test is registered for a suite that is not named as its rule, for a rule whose cases expect data their
 * messages do not use, or for one whose module names an Effect member that does not exist: its name and the problems as
 * sentences.
 */
export type FailingRegistration = (ruleName: string, problems: readonly [string, ...string[]]) => void;

/**
 * Registers one failing Vitest test, which tells the problems, under the suite's name.
 */
const registerFailing: FailingRegistration = (ruleName, problems) => {
  RuleTester.describe(ruleName, () => {
    RuleTester.it('is named as its rule, expects only data its message uses and names only Effect members that exist', () => {
      assert.fail(Array.join(problems, '\n'));
    });
  });
};

/**
 * An expected error whose suggestions leave the code of its case with the imports the case got.
 */
const errorWithImports = (imports: string) => {
  return (entry: ErrorEntry): ErrorEntry => {
    if (Predicate.isString(entry) || Predicate.isRegExp(entry) || Predicate.isNullish(entry.suggestions)) {
      return entry;
    }

    return {
      ...entry,
      suggestions: Array.map(entry.suggestions, (suggestion) => {
        return {
          ...suggestion,
          output: String.concat(suggestion.output, imports),
        };
      }),
    };
  };
};

/**
 * A rejected case with the imports of Effect it leaves out, in its code and, as no fix touches them, in what the fixes
 * and the suggestions of its errors leave.
 */
const rejectedWithImports = (testCase: RuleTester.InvalidTestCase): RuleTester.InvalidTestCase => {
  const { code, errors, output } = testCase;
  const imports = missingEffectImports(code);

  const completed = {
    ...testCase,
    code: String.concat(code, imports),
    errors: Predicate.isNumber(errors) ? errors : Array.map(errors, errorWithImports(imports)),
  };

  if (!Predicate.isString(output)) {
    return completed;
  }

  return {
    ...completed,
    output: String.concat(output, imports),
  };
};

/**
 * The cases of a suite with the imports of Effect they leave out ({@link missingEffectImports}), so that a rule that
 * asks where a name comes from answers as it does in a file.
 */
const withImports = ({ invalid, valid }: RunArguments[2]): RunArguments[2] => {
  return {
    invalid: Array.map(invalid, rejectedWithImports),
    valid: Array.map(valid, (testCase) => {
      if (Predicate.isString(testCase)) {
        return String.concat(testCase, missingEffectImports(testCase));
      }

      return {
        ...testCase,
        code: String.concat(testCase.code, missingEffectImports(testCase.code)),
      };
    }),
  };
};

/**
 * A rule that fails a case, by an error as it starts, whose code uses a name of Effect that the case neither imports
 * nor declares, nor got the import of from {@link withImports}.
 */
const refusingFreeNames = (rule: RunArguments[1]): RunArguments[1] => {
  if (!Predicate.hasProperty(rule, 'create')) {
    return rule;
  }

  return {
    ...rule,
    create: (context) => {
      const free = undeclaredEffectNames(context.sourceCode);

      if (Array.isReadonlyArrayNonEmpty(free)) {
        assert.fail(`The case uses ${Array.join(free, ', ')} of Effect without importing it, and the tester did not see to add the import: write it, since a rule may answer otherwise for a name nothing declares.`);
      }

      return rule.create(context);
    },
  };
};

/**
 * A RuleTester that registers a failing test (`register`), instead of the rule's cases, for a house rule's suite that
 * adds something to the rule's name ({@link suiteNameProblems}), for an expected error whose `data` its message does
 * not use ({@link unusedExpectedData}), or for a house rule whose module quotes a `Module.name`
 * that Effect does not export ({@link unknownEffectMembers}), which the rule's own run then catches, not only the
 * helper-table test.
 */
export const checked = (tester: Pick<RuleTester, 'run'>, register: FailingRegistration = registerFailing, sourceOf: (ruleName: string) => string = houseRuleSource): Pick<RuleTester, 'run'> => {
  return {
    run: (ruleName, rule, tests) => {
      const problems = [...suiteNameProblems(ruleName), ...unusedExpectedData(rule, tests), ...unknownMemberProblems(sourceOf(ruleName))];

      if (!Array.isReadonlyArrayNonEmpty(problems)) {
        tester.run(ruleName, refusingFreeNames(rule), withImports(tests));

        return;
      }

      register(ruleName, problems);
    },
  };
};

/**
 * Runs Oxlint rule cases as Vitest tests (RuleTester picks up the global `describe` and `it` that `test.globals`
 * installs), parsing every case as a TypeScript module with the ECMAScript globals, as the workspace sources are
 * linted. An expected error whose `data` the message does not use fails.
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
 * Runs Oxlint rule cases as Vitest tests with the default parser options, which read cases as JavaScript. An expected
 * error whose `data` the message does not use fails.
 */
export const scriptRuleTester = checked(new RuleTester());
