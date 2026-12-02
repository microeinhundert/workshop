import { noArrayIndexRead } from '#src/app/lint/no-array-index-read.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'indexRead',
};

ruleTester.run('house/no-array-index-read', noArrayIndexRead, {
  invalid: [
    {
      code: "import { Array } from 'effect';\nconst parts = Array.drop(words, 1);\nif (Array.isReadonlyArrayNonEmpty(parts)) {\n  run(parts[1]);\n}",
      errors: [ERROR],
      name: 'a non-empty guard does not type the second element',
    },
    {
      code: "import { Array } from 'effect';\nconst rest = Array.difference(Array.drop(words, 2), flags);\nif (rest[0] !== 'build') {\n  run();\n}",
      errors: [ERROR],
      name: 'a const bound to an Array function call',
    },
    {
      code: "import { Array } from 'effect';\nconst first = Array.drop(words, 2)[0];",
      errors: [ERROR],
      name: 'an Array function call read directly',
    },
    {
      code: "import { Array } from 'effect';\nconst first = Array.drop(2)(words)[1]?.name;",
      errors: [ERROR],
      name: 'a curried call and an optional chain',
    },
    {
      code: "import * as Arr from 'effect/Array';\nconst first = Arr.filter(words, isShort)[0];",
      errors: [ERROR],
      name: 'an aliased import',
    },
    {
      code: "import { Array, pipe } from 'effect';\nconst first = pipe(words, Array.drop(2))[0];",
      errors: [ERROR],
      name: 'a pipe ending in an Array step',
    },
    {
      code: 'const first = line.split(",")[0];',
      errors: [ERROR],
      name: 'split',
    },
    {
      code: 'const parts = line.split(",");\nconst second = parts[1];',
      errors: [ERROR],
      name: 'a const bound to split',
    },
    {
      code: 'const visible = items.filter(isVisible).map(toName);\nconst first = visible[0];',
      errors: [ERROR],
      name: 'native array methods chained',
    },
    {
      code: "import { String } from 'effect';\nconst parts = String.split(line, ',');\nconst last = parts[2];",
      errors: [ERROR],
      name: 'String.split of effect',
    },
    {
      code: 'const chars = [1, 2].concat([3]);\nconst first = chars[0];',
      errors: [ERROR],
      name: 'concat on an array literal',
    },
    {
      code: "import { pipe, Predicate } from 'effect';\nconst parts = line.split(',');\nconst ok = pipe(parts, Predicate.isTupleOf(2)) && parts[1] === 'a';",
      errors: [ERROR],
      name: 'a tuple guard as a pipe step, which narrows nothing',
    },
    {
      code: "import { Predicate } from 'effect';\nconst parts = line.split(',');\nconst ok = Predicate.isTupleOfAtLeast(parts, 1) && parts[3] === 'a';",
      errors: [ERROR],
      name: 'an index at or past the length of an at-least guard',
    },
  ],
  valid: [
    {
      code: "import { Predicate } from 'effect';\nconst parts = line.split(',');\nconst ok = Predicate.isTupleOfAtLeast(parts, 2) && parts[1] === 'a';",
      name: 'an index below the length of an at-least guard',
    },
    {
      code: "import { Array } from 'effect';\nconst pair = Array.splitAt(words, 1);\nconst head = pair[0];",
      name: 'a tuple result',
    },
    {
      code: "import { Array, pipe } from 'effect';\nconst pair = pipe(words, Array.partition(isShort));\nconst head = pair[1];",
      name: 'a tuple result as a pipe step',
    },
    {
      code: "import { Array } from 'effect';\nconst parts = Array.drop(words, 1);\nif (Array.isReadonlyArrayNonEmpty(parts)) {\n  run(parts[0]);\n}",
      name: 'the first element after a non-empty guard',
    },
    {
      code: "import { Predicate } from 'effect';\nconst parts = line.split(',');\nconst ok = Predicate.isTupleOf(2)(parts) && parts[1] === 'a';",
      name: 'a data-last tuple guard',
    },
    {
      code: "import { Predicate } from 'effect';\nconst parts = line.split(',');\nconst run = () => {\n  if (Predicate.isTupleOf(parts, 2)) {\n    return items.map(() => parts[1]);\n  }\n};",
      name: 'a read in a callback below the guard',
    },
    {
      code: 'const first = line.split(",")[index];',
      name: 'a computed key that is not a number literal',
    },
    {
      code: "const parts = line.split(',');\nparts[0] = 'x';\nparts[1]++;",
      name: 'an assignment target',
    },
    {
      code: 'const found = text.match(/a(b)/u);\nconst group = found?.[1];\nconst whole = /a/u.exec(text)[0];',
      name: 'regex match arrays',
    },
    {
      code: 'const letter = text.slice(1)[0];',
      name: 'slice of an unknown receiver, which may be a string',
    },
    {
      code: 'const first = items[0];',
      name: 'a parameter or unknown binding',
    },
    {
      code: 'let parts = line.split(",");\nconst first = parts[0];',
      name: 'a let binding',
    },
    {
      code: "import { Predicate } from 'effect';\nconst parts = line.split(',');\nif (Predicate.isTupleOf(parts, 2)) {\n  const [left] = parts;\n  run(parts[0]);\n}",
      name: 'narrowed by isTupleOf',
    },
    {
      code: "import { Predicate } from 'effect';\nconst parts = line.split(',');\nconst ok = Predicate.isTupleOfAtLeast(parts, 1) && parts[0] === 'a';",
      name: 'narrowed by isTupleOfAtLeast in an && chain',
    },
    {
      code: "import { Array } from 'effect';\nconst first = Array.head(Array.drop(words, 2));",
      name: 'the idiomatic read',
    },
    {
      code: "import { Array } from 'other';\nconst first = Array.drop(words, 2)[0];",
      name: 'an Array of another package',
    },
  ],
});
