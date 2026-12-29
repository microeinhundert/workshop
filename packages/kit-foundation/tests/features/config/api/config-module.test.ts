import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertTrue } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, Path, pipe, Predicate, Schema, String } from 'effect';

import { configModule } from '#src/features/config/api/config-module.ts';
import { DEMO_TOOL } from '#tests/helpers/demo-tool.ts';

/**
 * The demo tool's configuration: a list of rule names.
 */
const DemoConfigSchema = Schema.Struct({
  rules: Schema.Array(Schema.String),
});

/**
 * Loads a file as the demo tool's configuration.
 */
const demoConfig = configModule(DEMO_TOOL, DemoConfigSchema);

/**
 * Loads the file of the given name in the given folder, as the only file of its chain.
 */
const loadIn = Effect.fn('loadIn')(function* (root: string, name: string) {
  const path = yield* Path.Path;
  const file = path.join(root, name);

  return yield* demoConfig({
    files: [file],
    path: file,
  });
});

layer(NodeServices.layer)('Config module', (it) => {
  it.effect('decodes the JSON a .json file holds', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'demo.config.json': {
          rules: ['one'],
        },
      });

      const config = yield* loadIn(root, 'demo.config.json');

      assert.deepStrictEqual(config, {
        rules: ['one'],
      });
    });
  });

  it.effect('decodes the default export of a TypeScript module', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'demo.config.ts': "const rules: readonly string[] = ['two'];\nexport default { rules };\n",
      });

      const config = yield* loadIn(root, 'demo.config.ts');

      assert.deepStrictEqual(config, {
        rules: ['two'],
      });
    });
  });

  it.effect('reports a .json file that is not JSON as unloadable, naming the check to run', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'demo.config.json': '{ not json',
      });

      const file = path.join(root, 'demo.config.json');

      const failure = yield* loadIn(root, 'demo.config.json').pipe(Effect.flip);

      assert.deepStrictEqual(
        [failure._tag, failure.files, failure.fix],
        ['ConfigUnloadable', [file], `Make ${file} load (a JSON file holds one JSON object; a TypeScript file default-exports \`defineConfig({ … })\` and imports only what resolves from its folder), then run \`demo-kit config check\` until it passes.`],
      );
      assertTrue(pipe(failure.message, String.startsWith(`The demo configuration ${file} could not be loaded: it is not JSON (`)));
    });
  });

  it.effect('names a rebuild as the cause of a load that fails with the TypeError of a missing bind', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'demo.config.mjs': 'throw new TypeError("Cannot read properties of undefined (reading \'bind\')");\n',
      });

      const failure = yield* loadIn(root, 'demo.config.mjs').pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigUnloadable');
      assertTrue(pipe(failure.message, String.includes('while a build rewrites it')));
      assertTrue(pipe(failure.fix, String.startsWith('Retry in a moment')));
    });
  });

  it.effect('names a rebuild as the cause of a load that rejects with the bare string of Effect’s runLoop defect', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'demo.config.mjs': "throw 'Fiber.runLoop: Not a valid effect: undefined';\n",
      });

      const failure = yield* loadIn(root, 'demo.config.mjs').pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigUnloadable');
      assertTrue(pipe(failure.message, String.includes('while a build rewrites it')));
    });
  });

  it.effect('words a load that fails with a bug of the configuration itself without a rebuild', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'demo.config.mjs': 'throw new TypeError("Cannot read properties of undefined (reading \'map\')");\n',
      });

      const failure = yield* loadIn(root, 'demo.config.mjs').pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigUnloadable');
      assertTrue(!pipe(failure.message, String.includes('build')));
    });
  });

  it.effect('reports a module without a default export as unloadable', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'demo.config.ts': 'export const rules = [];\n',
      });

      const failure = yield* loadIn(root, 'demo.config.ts').pipe(Effect.flip);

      assert.strictEqual(failure.message, `The demo configuration ${path.join(root, 'demo.config.ts')} could not be loaded: it has no default export.`);
    });
  });

  it.effect('reports a module that throws as unloadable, naming the error and holding it', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'demo.config.ts': "throw new RangeError('no rules today');\n",
      });

      const failure = yield* loadIn(root, 'demo.config.ts').pipe(Effect.flip);

      assertTrue(Predicate.isTagged(failure, 'ConfigUnloadable'));
      assert.instanceOf(failure.cause, RangeError);
      assert.include(failure.message, 'could not be loaded: RangeError: no rules today.');
    });
  });

  // Vitest transforms the TypeScript module it imports, so it never meets Node's refusal: each case throws it as Node
  // words it. The docs examples of the kits (`troubleshooting/commonjs.txt`) hold the refusal of Node itself.
  it.effect.each([
    {
      refusal: 'Cannot use import statement outside a module',
    },
    {
      refusal: "Unexpected token 'export'",
    },
    {
      refusal: "Cannot use 'import.meta' outside a module",
    },
    {
      refusal: 'await is only valid in async functions and the top level bodies of modules',
    },
  ])('names the package.json whose type keeps a TypeScript module from loading: $refusal', ({ refusal }) => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'package.json': {
          type: 'commonjs',
        },
        'settings/demo.config.ts': `throw new SyntaxError(\`${refusal}\`);\n`,
      });

      const failure = yield* loadIn(root, 'settings/demo.config.ts').pipe(Effect.flip);

      assertTrue(Predicate.isTagged(failure, 'ConfigUnloadable'));
      assert.instanceOf(failure.cause, SyntaxError);
      assert.include(failure.message, `could not be loaded: SyntaxError: ${refusal}.`);
      assertTrue(pipe(failure.fix, String.startsWith(`Set \`"type": "module"\` in ${path.join(root, 'package.json')} (\`npm pkg set type=module\` in its folder)`)));
    });
  });

  it.effect.each([
    {
      files: {
        'demo.config.ts': "throw new SyntaxError('Unexpected token `=`');\n",
        'package.json': {
          type: 'commonjs',
        },
      },
      name: 'a syntax error of its own',
    },
    {
      files: {
        'demo.config.ts': "throw new SyntaxError('Cannot use import statement outside a module');\n",
        'package.json': {
          type: 'module',
        },
      },
      name: 'the type of a package it loads, its own being a module',
    },
  ])('leaves the type out of the fix of a module that fails on $name', ({ files }) => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory(files);

      const failure = yield* loadIn(root, 'demo.config.ts').pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigUnloadable');
      assertTrue(pipe(failure.fix, String.startsWith('Make ')));
    });
  });

  it.effect('reports a module that throws a value nothing can be read of as unloadable', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'demo.config.mjs': 'const { proxy, revoke } = Proxy.revocable({}, {});\nrevoke();\nthrow proxy;\n',
      });

      const failure = yield* loadIn(root, 'demo.config.mjs').pipe(Effect.flip);

      assert.include(failure.message, 'could not be loaded: [inspection threw].');
    });
  });

  it.effect('reports a file that is missing as unloadable', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory();

      const failure = yield* loadIn(root, 'demo.config.json').pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'ConfigUnloadable');
    });
  });

  it.effect('reports a value its decoder refuses as an invalid configuration of the tool', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'demo.config.json': {
          rules: [1],
        },
      });

      const file = path.join(root, 'demo.config.json');

      const failure = yield* loadIn(root, 'demo.config.json').pipe(Effect.flip);

      assert.deepStrictEqual([failure._tag, failure.fix], ['ConfigInvalid', `Correct ${file}, then run \`demo-kit config check\` until it passes.`]);
      assertTrue(pipe(failure.message, String.startsWith(`The demo configuration ${file} is invalid: it does not decode as a demo configuration (`)));
    });
  });

  it.effect('refuses a key the configuration does not name', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'demo.config.json': {
          ruels: [],
          rules: [],
        },
      });

      const failure = yield* loadIn(root, 'demo.config.json').pipe(Effect.flip);

      assert.deepStrictEqual([failure._tag, pipe(failure.message, String.includes('ruels'))], ['ConfigInvalid', true]);
    });
  });
});
