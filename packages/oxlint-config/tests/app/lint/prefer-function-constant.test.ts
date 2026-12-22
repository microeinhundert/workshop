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
 * A rejected case, the helper its diagnostic names and the code its fix writes, or `null` where it writes none.
 */
const rejected = (code: string, helper: string, output: null | string) => {
  return {
    code,
    errors: [error(helper)],
    output,
  };
};

/**
 * The import of `Function` the fix adds to a module that imports nothing from `effect`.
 */
const FUNCTION_IMPORT = "import { Function } from 'effect';\n";

ruleTester.run('house/prefer-function-constant', preferFunctionConstant, {
  invalid: [
    rejected('const f = () => true;', 'Function.constTrue', `${FUNCTION_IMPORT}const f = Function.constTrue;`),
    // A handler of a call that is no file system call, and a later step beside the swallowing one, still count.
    rejected("import { Effect } from 'effect';\nconst text = read.pipe(Effect.orElseSucceed(() => ''));", 'Function.constant(value)', "import { Effect, Function } from 'effect';\nconst text = read.pipe(Effect.orElseSucceed(Function.constant('')));"),
    rejected(
      "import { Effect, Function } from 'effect';\nconst text = fileSystem.readFileString(file).pipe(Effect.orElseSucceed(Function.constant('')), Effect.map(() => ''));",
      'Function.constant(value)',
      "import { Effect, Function } from 'effect';\nconst text = fileSystem.readFileString(file).pipe(Effect.orElseSucceed(Function.constant('')), Effect.map(Function.constant('')));",
    ),
    rejected('const f = () => { return false; };', 'Function.constFalse', `${FUNCTION_IMPORT}const f = Function.constFalse;`),
    rejected('const f = () => null;', 'Function.constNull', `${FUNCTION_IMPORT}const f = Function.constNull;`),
    rejected('const f = () => undefined;', 'Function.constUndefined', `${FUNCTION_IMPORT}const f = Function.constUndefined;`),
    rejected('const f = () => void 0;', 'Function.constUndefined', `${FUNCTION_IMPORT}const f = Function.constUndefined;`),
    rejected('const f = () => {};', 'Function.constVoid', `${FUNCTION_IMPORT}const f = Function.constVoid;`),
    rejected('const f = () => { return; };', 'Function.constVoid', `${FUNCTION_IMPORT}const f = Function.constVoid;`),
    rejected("const f = () => 'text';", 'Function.constant(value)', `${FUNCTION_IMPORT}const f = Function.constant('text');`),
    rejected('const f = () => 42;', 'Function.constant(value)', `${FUNCTION_IMPORT}const f = Function.constant(42);`),
    rejected('const f = () => `text`;', 'Function.constant(value)', `${FUNCTION_IMPORT}const f = Function.constant(\`text\`);`),
    rejected('const f = () => [];', 'Function.constant([])', null),
    rejected('const f = () => ({});', 'Function.constant({})', null),
    rejected('const f = () => { return []; };', 'Function.constant([])', null),
    rejected('const limit = 3;\nconst f = () => limit;', 'Function.constant(value)', `${FUNCTION_IMPORT}const limit = 3;\nconst f = Function.constant(limit);`),
    rejected('const g = (limit) => () => { return limit; };', 'Function.constant(value)', `${FUNCTION_IMPORT}const g = (limit) => Function.constant(limit);`),
    rejected('const f = () => ([] as string[]);', 'Function.constant([])', null),
    rejected('cache.sync(() => []);', 'Function.constant([])', null),
    rejected('xs.pipe(Option.getOrElse(() => []));', 'Function.constant([])', null),
    rejected('const f = () => -1;', 'Function.constant(value)', `${FUNCTION_IMPORT}const f = Function.constant(-1);`),
    rejected('const f = () => +2n;', 'Function.constant(value)', `${FUNCTION_IMPORT}const f = Function.constant(+2n);`),
    rejected('const f = function () { return true; };', 'Function.constTrue', `${FUNCTION_IMPORT}const f = Function.constTrue;`),
    rejected("import { Option } from 'effect';\nxs.pipe(Option.getOrElse(function () { return -1; }));", 'Function.constant(value)', "import { Function, Option } from 'effect';\nxs.pipe(Option.getOrElse(Function.constant(-1)));"),
    rejected('const f = function () {};', 'Function.constVoid', `${FUNCTION_IMPORT}const f = Function.constVoid;`),
    rejected("import { Result } from 'effect';\nconst f = () => { return Result.failVoid; };", 'Function.constant(value)', "import { Function, Result } from 'effect';\nconst f = Function.constant(Result.failVoid);"),
    rejected("import { Effect } from 'effect';\nconst f = () => Effect.void;", 'Function.constant(value)', "import { Effect, Function } from 'effect';\nconst f = Function.constant(Effect.void);"),
    rejected("import * as Fx from 'effect/Effect';\nconst f = () => Fx.never;", 'Function.constant(value)', "import * as Fx from 'effect/Effect';\nimport { Function } from 'effect';\nconst f = Function.constant(Fx.never);"),
    rejected("import { Array, Effect, pipe } from 'effect';\nconst f = () => Effect.never;", 'Function.constant(value)', "import { Array, Effect, Function, pipe } from 'effect';\nconst f = Function.constant(Effect.never);"),
    rejected("import { Function as F } from 'effect';\nconst f = () => 42;", 'Function.constant(value)', "import { Function as F } from 'effect';\nconst f = F.constant(42);"),
    {
      code: "import { Effect, Function } from 'effect';\nconst f = () => Effect.void;\nconst g = () => true;",
      errors: [error('Function.constant(value)'), error('Function.constTrue')],
      output: "import { Effect, Function } from 'effect';\nconst f = Function.constant(Effect.void);\nconst g = Function.constTrue;",
    },
    rejected("import { value } from './value.ts';\nconst f = () => null;", 'Function.constNull', "import { value } from './value.ts';\nimport { Function } from 'effect';\nconst f = Function.constNull;"),
    rejected('#!/usr/bin/env node\nconst f = () => true;', 'Function.constTrue', `#!/usr/bin/env node\n${FUNCTION_IMPORT}const f = Function.constTrue;`),
    // No fix where it would drop a comment, or where the name `Function` means something else where the function is,
    // or where an import of it is a type.
    rejected('const f = () => {\n// Always on.\nreturn true;\n};', 'Function.constTrue', null),
    rejected('const Function = 1;\nconst f = () => true;', 'Function.constTrue', null),
    rejected("import { Function } from 'effect';\nconst g = (Function) => () => true;", 'Function.constTrue', null),
    rejected("import type { Function } from 'effect';\nconst f = () => true;", 'Function.constTrue', null),
    rejected("import { type Function, Effect } from 'effect';\nconst f = () => Effect.void;", 'Function.constant(value)', null),
  ],
  valid: [
    // A handler that swallows the failure of a file system call is reported by `no-swallowed-file-system-error`, whose
    // report stays after this rule's fix, so this rule leaves it alone.
    "import { Effect } from 'effect';\nconst text = fileSystem.readFileString(file).pipe(Effect.orElseSucceed(() => ''));",
    "import { Effect, pipe } from 'effect';\nconst text = pipe(fileSystem.readFileString(file), Effect.orElseSucceed(() => ''));",
    "import { Effect } from 'effect';\nconst text = Effect.orElseSucceed(fileSystem.readFileString(file), () => '');",
    "import { Effect } from 'effect';\nconst found = fileSystem.exists(file).pipe(Effect.match({ onFailure: () => false, onSuccess: (value) => value }));",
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
