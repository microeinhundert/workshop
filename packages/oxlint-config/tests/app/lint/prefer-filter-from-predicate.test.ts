import { preferFilterFromPredicate } from '#src/app/lint/prefer-filter-from-predicate.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a hand-written filter that keeps its input when a condition holds.
 */
const FROM_PREDICATE_ERROR = {
  messageId: 'fromPredicate',
};

/**
 * The diagnostic of such a filter passed to `Array.filterMap`, which `Array.filter` replaces.
 */
const ARRAY_FILTER_ERROR = {
  messageId: 'arrayFilter',
};

/**
 * A module that imports `Result` and `Array` from `effect` before the given code.
 */
const withImports = (code: string) => {
  return `import { Array, Result } from 'effect';\n${code}`;
};

ruleTester.run('house/prefer-filter-from-predicate', preferFilterFromPredicate, {
  invalid: [
    {
      code: withImports('const kept = (x) => {\nif (!isWanted(x)) {\nreturn Result.failVoid;\n}\nreturn Result.succeed(x);\n};'),
      errors: [FROM_PREDICATE_ERROR],
      name: 'a guard that drops, then the input kept',
    },
    {
      code: withImports('const kept = (x) => {\nif (isWanted(x)) {\nreturn Result.succeed(x);\n}\nreturn Result.fail(x);\n};'),
      errors: [FROM_PREDICATE_ERROR],
      name: 'a guard that keeps, then the input failed',
    },
    {
      code: withImports('const kept = function (x) {\nif (isWanted(x)) return Result.succeed(x);\nelse return Result.failVoid;\n};'),
      errors: [FROM_PREDICATE_ERROR],
      name: 'an if with an else',
    },
    {
      code: withImports('const kept = (x) => (isWanted(x) ? Result.succeed(x) : Result.failVoid);'),
      errors: [FROM_PREDICATE_ERROR],
      name: 'a conditional expression body',
    },
    {
      code: withImports('const kept = (x) => {\nreturn isWanted(x) ? Result.fail(x) : Result.succeed(x);\n};'),
      errors: [FROM_PREDICATE_ERROR],
      name: 'a returned conditional that fails first',
    },
    {
      code: withImports('const [patterns, resolved] = Array.partition(writes, (write) => {\nif (!isPattern(write.path)) {\nreturn Result.fail(write);\n}\nreturn Result.succeed(write);\n});'),
      errors: [FROM_PREDICATE_ERROR],
      name: 'the function of Array.partition',
    },
    {
      code: withImports('const tabs = Array.filterMap(nodes, (node) => {\nif (node.type !== "folder") {\nreturn Result.failVoid;\n}\nreturn Result.succeed(node);\n});'),
      errors: [ARRAY_FILTER_ERROR],
      name: 'the function of Array.filterMap',
    },
    {
      code: "import * as R from 'effect/Result';\nconst kept = (x) => {\nif (!isWanted(x)) {\nreturn R.failVoid;\n}\nreturn R.succeed(x);\n};",
      errors: [FROM_PREDICATE_ERROR],
      name: 'the Result module under another name',
    },
  ],
  valid: [
    // The kept value is not the input itself.
    withImports('const kept = (x) => {\nif (!isWanted(x)) {\nreturn Result.failVoid;\n}\nreturn Result.succeed(x.name);\n};'),
    withImports('const kept = (x) => (isWanted(x) ? Result.succeed(other) : Result.failVoid);'),
    // The failure carries something other than the input or nothing.
    withImports('const kept = (x) => {\nif (!isWanted(x)) {\nreturn Result.fail("unwanted");\n}\nreturn Result.succeed(x);\n};'),
    // Both branches keep, or the function does more than choose.
    withImports('const kept = (x) => (isWanted(x) ? Result.succeed(x) : Result.succeed(x));'),
    withImports('const kept = (x) => {\nlog(x);\nif (!isWanted(x)) {\nreturn Result.failVoid;\n}\nreturn Result.succeed(x);\n};'),
    // A second parameter or a destructured one, which a predicate of the input alone does not see.
    withImports('const kept = (x, i) => (i > 0 ? Result.succeed(x) : Result.failVoid);'),
    withImports('const kept = ({ name }) => (name ? Result.succeed(name) : Result.failVoid);'),
    // A Result of no `effect` import.
    "import { Result } from 'other'; const kept = (x) => (isWanted(x) ? Result.succeed(x) : Result.failVoid);",
    withImports('const kept = Filter.fromPredicate(isWanted);'),
  ],
});
