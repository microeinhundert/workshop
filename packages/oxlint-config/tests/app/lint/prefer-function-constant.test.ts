import { preferFunctionConstant } from '#src/app/lint/prefer-function-constant.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a rejected case, naming the helper to use.
 */
const error = (helper: string) => {
  return {
    data: {
      helper,
    },
    messageId: 'useConstant',
  };
};

/**
 * A rejected case and the helper its diagnostic names.
 */
const rejected = (code: string, helper: string) => {
  return {
    code,
    errors: [error(helper)],
  };
};

ruleTester.run('house/prefer-function-constant', preferFunctionConstant, {
  invalid: [
    rejected('const f = () => true;', 'Function.constTrue'),
    rejected('const f = () => { return false; };', 'Function.constFalse'),
    rejected('const f = () => null;', 'Function.constNull'),
    rejected('const f = () => undefined;', 'Function.constUndefined'),
    rejected('const f = () => void 0;', 'Function.constUndefined'),
    rejected('const f = () => {};', 'Function.constVoid'),
    rejected('const f = () => { return; };', 'Function.constVoid'),
    rejected("const f = () => 'text';", 'Function.constant(value)'),
    rejected('const f = () => 42;', 'Function.constant(value)'),
    rejected('const f = () => `text`;', 'Function.constant(value)'),
    rejected('const f = () => [];', 'Function.constant([])'),
    rejected('const f = () => ({});', 'Function.constant({})'),
    rejected('const f = () => { return []; };', 'Function.constant([])'),
    rejected('const limit = 3;\nconst f = () => limit;', 'Function.constant(value)'),
    rejected('const g = (limit) => () => { return limit; };', 'Function.constant(value)'),
    rejected('const f = () => ([] as string[]);', 'Function.constant([])'),
    rejected('cache.sync(() => []);', 'Function.constant([])'),
    rejected('xs.pipe(Option.getOrElse(() => []));', 'Function.constant([])'),
    rejected('const f = () => -1;', 'Function.constant(value)'),
    rejected('const f = () => +2n;', 'Function.constant(value)'),
    rejected('const f = function () { return true; };', 'Function.constTrue'),
    rejected('xs.pipe(Option.getOrElse(function () { return -1; }));', 'Function.constant(value)'),
    rejected('const f = function () {};', 'Function.constVoid'),
    rejected("import { Result } from 'effect';\nconst f = () => { return Result.failVoid; };", 'Function.constant(value)'),
    rejected("import { Effect } from 'effect';\nconst f = () => Effect.void;", 'Function.constant(value)'),
    rejected("import * as Fx from 'effect/Effect';\nconst f = () => Fx.never;", 'Function.constant(value)'),
  ],
  valid: [
    // A member of no `effect` import, which may change, a computed member and a member of a member.
    'const f = () => state.value;',
    "import { Effect } from 'effect';\nconst f = () => Effect[key];",
    "import { Result } from 'effect';\nconst f = () => Result.failVoid.value;",
    // Arrows that have parameters.
    'const f = (x) => true;',
    'const f = (_) => { return null; };',
    // A fresh `[]` or `{}` per call, since the caller may mutate it.
    "import { Effect } from 'effect';\nEffect.sync(() => []);",
    "import { Effect } from 'effect';\nEffect.suspend(() => ({}));",
    "import { Array } from 'effect';\nArray.makeBy(3, () => []);",
    "import { sync } from 'effect/Effect';\nsync(() => []);",
    "import * as Fx from 'effect/Effect';\nFx.sync(() => ({}));",
    "import { Layer } from 'effect';\nLayer.sync(Tag, () => ({}));",
    "import { Sink } from 'effect';\nSink.sync(() => []);",
    "import { Channel } from 'effect';\nChannel.suspend(() => []);",
    "import { Chunk } from 'effect';\nChunk.makeBy(3, () => []);",
    "import { Iterable } from 'effect';\nIterable.makeBy(3, () => ({}));",
    "import { Effect } from 'effect';\npipe(effect, Effect.orElseSucceed(() => []));",
    "import { Stream } from 'effect';\npipe(stream, Stream.orElseSucceed(() => ({})));",
    // A binding that can change or does not exist yet when the arrow is made.
    'let count = 0;\nconst f = () => count;\ncount = 1;',
    'const f = () => later;\nconst later = 1;',
    'const self = () => self;',
    'import { value } from "./value.ts";\nconst f = () => value;',
    'const f = () => globalThing;',
    // More than a returned constant.
    'const f = () => compute();',
    'const f = () => [1];',
    'const f = () => ({ a: 1 });',
    'const f = () => /x/g;',
    `const f = () => \`a\${b}\`;`,
    'const f = () => { log(); return true; };',
    'const f = () => { const x = 1; return x; };',
    'const f = async () => true;',
    'const f = () => -count;',
    'const f = () => !0;',
    'const f = function (x) { return true; };',
    'const f = async function () { return true; };',
    'const f = function* () { return true; };',
    'const f = function () { return this; };',
    'const box = { open() { return true; } };',
    'const box = { get open() { return true; } };',
    'class Box { open() { return true; } }',
    'const f = () => (x) => true;',
    // Already the helpers.
    'const f = Function.constTrue;',
    'const f = Function.constant(limit);',
  ],
});
