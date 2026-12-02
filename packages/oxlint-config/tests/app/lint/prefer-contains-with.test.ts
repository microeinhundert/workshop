import { preferContainsWith } from '#src/app/lint/prefer-contains-with.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A rejected case that reports one diagnostic.
 */
const rejected = (code: string, equivalence: string) => {
  return {
    code,
    errors: [
      {
        data: {
          equivalence,
        },
        messageId: 'containsWith',
      },
    ],
  };
};

ruleTester.run('house/prefer-contains-with', preferContainsWith, {
  invalid: [
    rejected("import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, (target) => WORDS(passed, target));", 'WORDS'),
    rejected("import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, (target) => WORDS(target, passed));", 'WORDS'),
    rejected("import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, (target) => { return WORDS(passed, target); });", 'WORDS'),
    rejected("import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, function (target) { return WORDS(passed, target); });", 'WORDS'),
    rejected("import { Array, String, pipe } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = pipe(names, Array.some((target) => WORDS(passed, target)));", 'WORDS'),
    rejected("import { Array, Record } from 'effect';\nconst SAME = Record.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, (target) => SAME(target, passed));", 'SAME'),
    rejected("import { Array, Equivalence } from 'effect';\nconst SAME = Equivalence.Array(Equivalence.strictEqual());\nconst has = Array.some(names, (target) => SAME(target, passed));", 'SAME'),
    rejected("import { Array, Equivalence } from 'effect';\nconst SAME = Equivalence.strictEqual();\nconst has = Array.some(names, (target) => SAME(target, passed));", 'SAME'),
    rejected("import { Array, String } from 'effect';\nconst has = Array.some(names, (target) => String.Equivalence(passed, target));", 'String.Equivalence'),
    rejected("import { Array, Number } from 'effect';\nconst has = Array.some(names, (target) => Number.Equivalence(target, passed));", 'Number.Equivalence'),
    rejected("import { Array, Equivalence } from 'effect';\nconst has = Array.some(names, (target) => Equivalence.String(target, passed));", 'Equivalence.String'),
    rejected("import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, (target) => WORDS(passed.id, target));", 'WORDS'),
    rejected("import { Array, String } from 'effect';\nconst SAME = String.Equivalence;\nconst has = Array.some(names, (target) => SAME(target, passed));", 'SAME'),
    rejected("import { Array, Schema } from 'effect';\nconst SAME = Schema.toEquivalence(Item);\nconst has = Array.some(names, (target) => SAME(target, passed));", 'SAME'),
  ],
  valid: [
    "import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, (target) => WORDS(read(), target));",
    "import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, (target) => WORDS(this.passed, target));",
    "import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, (target) => WORDS(passed[key], target));",

    "import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.containsWith(WORDS)(names, passed);",
    "import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, (target) => WORDS(target, target));",
    "import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, (target) => WORDS(target.id, passed));",
    "import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, (target) => WORDS(target, passed) && target.ready);",
    "import { Array } from 'effect';\nconst has = Array.some(names, (target) => same(passed, target));",
    "import { Array } from 'effect';\nconst same = (a, b) => a === b;\nconst has = Array.some(names, (target) => same(passed, target));",
    "import { Array } from 'effect';\nlet WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, (target) => WORDS(passed, target));",
    "import { Array } from 'other';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, (target) => WORDS(passed, target));",
    "import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.every(names, (target) => WORDS(passed, target));",
    "import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = names.some((target) => WORDS(passed, target));",
    "import { Array, String } from 'effect';\nconst WORDS = Array.makeEquivalence(String.Equivalence);\nconst has = Array.some(names, (target, index) => WORDS(passed, target));",
  ],
});
