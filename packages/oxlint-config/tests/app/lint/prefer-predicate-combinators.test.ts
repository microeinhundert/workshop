import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, pipe, String } from 'effect';

import { preferPredicateCombinators } from '#src/app/lint/prefer-predicate-combinators.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * A rejected case that reports one diagnostic.
 */
const rejected = (code: string, messageId: string) => {
  return {
    code,
    errors: [
      {
        messageId,
      },
    ],
  };
};

ruleTester.run('house/prefer-predicate-combinators', preferPredicateCombinators, {
  invalid: [
    rejected('const kept = values.filter((value) => !isFoo(value));', 'negate'),
    rejected('const kept = values.filter((value) => { return !Predicate.isString(value); });', 'negate'),
    rejected('const kept = values.filter((value) => isFoo(value) && isBar(value));', 'combine'),
    rejected('const kept = values.filter((value) => isFoo(value) || isBar(value) || isBaz(value));', 'combine'),
    rejected('const kept = values.filter((value) => isFoo(value.name) && isBar(value.id));', 'field'),
    rejected('const kept = values.filter((value) => isObject(value) && isString(value.name));', 'combine'),
    rejected('const kept = values.filter((value) => isFoo(value.name) || isBar(value));', 'combine'),
    rejected("import { Predicate } from 'effect';\nconst both = Predicate.every([isFoo, isBar]);", 'list'),
    rejected("import { Predicate } from 'effect';\nconst either = Predicate.some([isFoo, isBar]);", 'list'),
    rejected("import * as P from 'effect/Predicate';\nconst both = P.every([isFoo, isBar]);", 'list'),
    rejected("import { Predicate } from 'effect';\nconst any = Predicate.or(Predicate.or(isFoo, isBar), isBaz);", 'nested'),
    rejected("import { Predicate } from 'effect';\nconst all = Predicate.and(Predicate.and(isFoo, isBar), isBaz);", 'nested'),
    rejected("import { Predicate } from 'effect';\nconst mixed = Predicate.and(Predicate.or(isFoo, isBar), isBaz);", 'nested'),
    rejected("import * as P from 'effect/Predicate';\nconst any = P.or(P.or(isFoo, isBar), isBaz);", 'nested'),
    rejected("import { Array, Option } from 'effect';\nconst found = Array.some(items, (item) => item.ready && Option.exists(item.owner, isActive));", 'nestedSearch'),
    rejected("import { Array, Option } from 'effect';\nconst found = Array.some(links, (link) => Option.exists(link.info, isLinked) && link.type === 'dir');", 'nestedSearch'),
    rejected("import { Array } from 'effect';\nconst found = Array.every(items, (item) => Array.some(item.tags, isKnown) || item.ignored);", 'nestedSearch'),
    rejected("import { Option } from 'effect';\nconst kept = Option.filter(owner, (value) => value.active && Option.exists(value.team, isBig));", 'nestedSearch'),
    rejected("import { Array, Option } from 'effect';\nconst found = Array.some(items, (item) => { return item.ready && (item.open || Option.exists(item.owner, isActive)); });", 'nestedSearch'),
    rejected("import { Array, Option } from 'effect';\nconst found = Array.some(items, (item) => {\n  const builds = Option.exists(item.owner, isActive);\n  return item.ready || builds;\n});", 'nestedSearch'),
    rejected("import { Array, Option } from 'effect';\nconst found = Option.exists(owner, (value) => {\n  const tagged = Array.some(value.tags, isKnown);\n  const ready = value.ready;\n  return ready && tagged;\n});", 'nestedSearch'),
  ],
  valid: [
    'const kept = values.filter((value) => !value.done);',
    'const kept = values.filter((value) => !parse(value));',
    'const kept = values.filter((value) => isFoo(value) && value.ready);',
    'const kept = values.filter((value) => isFoo(value.name) || isBar(value.id));',
    'const kept = values.filter((value) => isFoo(value.name) && isBar(value.name));',
    'const kept = values.filter((value) => isFoo(value, other) && isBar(value));',
    'const kept = values.filter((value, index) => !isFoo(value));',
    'const kept = values.filter((value): value is Foo => !isFoo(value));',
    'const kept = values.filter((value) => !isFoo(value.name));',
    "import { Predicate } from 'effect';\nconst both = Predicate.every(checks);",
    "import { Predicate, pipe } from 'effect';\nconst both = pipe(isFoo, Predicate.and(isBar));",
    'const both = Predicate.every([isFoo, isBar]);',
    "import { Predicate } from 'effect';\nconst any = Predicate.or(isFoo, isBar);",
    "import { Predicate } from 'effect';\nconst any = Predicate.or(isFoo, Predicate.or(isBar, isBaz));",
    "import { Predicate, pipe } from 'effect';\nconst any = pipe(isFoo, Predicate.or(isBar), Predicate.or(isBaz));",
    'const any = Predicate.or(Predicate.or(isFoo, isBar), isBaz);',
    "import { Array } from 'effect';\nconst found = Array.some(items, (item) => Array.some(item.tags, isKnown));",
    "import { Array } from 'effect';\nconst found = Array.some(items, (item) => item.ready && isActive(item));",
    "import { Array, Option } from 'effect';\nconst found = items.some((item) => item.ready && Option.exists(item.owner, isActive));",
    "import { Option } from 'effect';\nconst found = Option.map(items, (item) => item.ready && Option.exists(item.owner, isActive));",
    "import { Array, Option } from 'effect';\nconst found = Array.some(items, (item) => {\n  const builds = item.owner;\n  return item.ready || builds;\n});",
    "import { Array, Option } from 'effect';\nconst found = Array.some(items, (item) => {\n  const builds = Option.exists(item.owner, isActive);\n  return builds;\n});",
    "import { Array, Option } from 'effect';\nconst found = Array.some(items, (item) => {\n  let builds = Option.exists(item.owner, isActive);\n  return item.ready || builds;\n});",
    "import { Array, Option } from 'effect';\nconst builds = Option.exists(owner, isActive);\nconst found = Array.some(items, (item) => item.ready || builds);",
    "import { Array, Option } from 'effect';\nfunction f(owner, items) {\n  const allowed = Option.exists(owner, isActive);\n  return Array.some(items, (item) => item.public || allowed);\n}",
  ],
});

describe('house/prefer-predicate-combinators message', () => {
  it('names the early return for a check that does not take the element', () => {
    assert.include(preferPredicateCombinators.meta?.messages?.nestedSearch, 'Check the other conditions first, each in an `if` that returns `false`, and end with the search.');
  });

  it('stays under about 40 words, so an agent can act on it at once', () => {
    const words = pipe(Option.fromNullishOr(preferPredicateCombinators.meta?.messages?.nestedSearch), Option.map(String.split(' ')), Option.map(Array.length), Option.getOrElse(Function.constant(Number.POSITIVE_INFINITY)));

    assert.isAtMost(words, 40);
  });

  it('names the reported construct, the Option.exists check joined with another condition', () => {
    assert.include(preferPredicateCombinators.meta?.messages?.nestedSearch, '`Option.exists`');
  });
});
