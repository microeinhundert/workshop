import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { BUNDLE, CUT_OFF_BUNDLE, PUBLISHED, runProbe, SOURCE } from '#tests/helpers/probe-kit.ts';

/**
 * A module that throws a value without a prototype while it loads, which has no conversion to a text.
 */
const UNTELLING_MODULE = "throw Object.create(null, { code: { enumerable: true, value: 'ENOLOAD' } });\n";

/**
 * How the launcher tells the value {@link UNTELLING_MODULE} throws.
 */
const THROWN = "[Object: null prototype] { code: 'ENOLOAD' }";

layer(NodeServices.layer)('The kit launcher', (it) => {
  it.effect('runs the bundle where it is built, and says nothing of its own', () => {
    return Effect.gen(function* () {
      const run = yield* runProbe({
        ...SOURCE,
        'dist/cli.mjs': BUNDLE,
      });

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [0, 'bundle: check\n', '']);
    });
  });

  it.effect('runs the source, resolving the kit to its sources, where the bundle is not built, and says why', () => {
    return Effect.gen(function* () {
      const run = yield* runProbe(SOURCE);

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [0, 'source: check\n', 'probe: dist/cli.mjs is not built, so it runs from src/ until `npm run build` builds it.\n']);
    });
  });

  it.effect('runs the source where the bundle cannot be loaded, and says why', () => {
    return Effect.gen(function* () {
      const run = yield* runProbe({
        ...SOURCE,
        'dist/cli.mjs': CUT_OFF_BUNDLE,
      });

      assert.deepStrictEqual([run.exitCode, run.stdout], [0, 'source: check\n']);
      assert.include(run.stderr, 'probe: dist/cli.mjs could not be loaded (SyntaxError');
    });
  });

  it.effect('runs the source where MICROEINHUNDERT_SOURCE=true asks for it, though the bundle is built, without a note', () => {
    return Effect.gen(function* () {
      const run = yield* runProbe(
        {
          ...SOURCE,
          'dist/cli.mjs': BUNDLE,
        },
        {
          MICROEINHUNDERT_SOURCE: 'true',
        },
      );

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [0, 'source: check\n', '']);
    });
  });

  it.effect('runs the source on any Node.js where the kit’s manifest names none it needs', () => {
    return Effect.gen(function* () {
      const run = yield* runProbe(
        {
          'package.json': '{"name":"probe-kit","type":"module"}\n',
          'src/app/bin.ts': "process.stdout.write('source\\n');\n",
        },
        {
          MICROEINHUNDERT_SOURCE: 'true',
        },
      );

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [0, 'source\n', '']);
    });
  });

  it.effect('ends with the kit’s failure code, naming the build, where the bundle is not built and there is no source', () => {
    return Effect.gen(function* () {
      const run = yield* runProbe(PUBLISHED);

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [3, '', 'probe cannot run: dist/cli.mjs is not built.\nFix: Run `npm run build` and run the command again.\n']);
    });
  });

  it.effect('ends with the kit’s failure code, advising a retry, where the bundle cannot be loaded and there is no source', () => {
    return Effect.gen(function* () {
      const run = yield* runProbe({
        ...PUBLISHED,
        'dist/cli.mjs': CUT_OFF_BUNDLE,
      });

      assert.strictEqual(run.exitCode, 3);
      assert.include(run.stderr, 'probe cannot run: dist/cli.mjs could not be loaded (SyntaxError');
      assert.include(run.stderr, 'Fix: A build of probe that runs at the same moment can cause this: run the command again in a moment, and if it fails again, run `npm run build`.\n');
    });
  });

  it.effect('ends with the kit’s failure code where MICROEINHUNDERT_SOURCE=true asks for a source the install does not hold', () => {
    return Effect.gen(function* () {
      const run = yield* runProbe(
        {
          ...PUBLISHED,
          'dist/cli.mjs': BUNDLE,
        },
        {
          MICROEINHUNDERT_SOURCE: 'true',
        },
      );

      assert.deepStrictEqual([run.exitCode, run.stdout], [3, '']);
      assert.include(run.stderr, 'probe has no src/ to run, which MICROEINHUNDERT_SOURCE=true asks for');
    });
  });

  it.effect('ends with the kit’s failure code, telling what was thrown, where the bundle throws a value no conversion turns into a text', () => {
    return Effect.gen(function* () {
      const run = yield* runProbe({
        ...PUBLISHED,
        'dist/cli.mjs': UNTELLING_MODULE,
      });

      assert.deepStrictEqual([run.exitCode, run.stdout], [3, '']);
      assert.include(run.stderr, `probe cannot run: dist/cli.mjs could not be loaded (${THROWN}).\nFix: `);
    });
  });

  it.effect('ends with the kit’s failure code, telling what was thrown, where the source throws such a value', () => {
    return Effect.gen(function* () {
      const run = yield* runProbe({
        ...SOURCE,
        'src/app/bin.ts': UNTELLING_MODULE,
      });

      assert.deepStrictEqual([run.exitCode, run.stdout], [3, '']);
      assert.include(run.stderr, `probe could not load its source: ${THROWN}\nFix: `);
    });
  });

  it.effect('ends with the kit’s failure code, naming the build, where the source cannot be loaded either', () => {
    return Effect.gen(function* () {
      const run = yield* runProbe({
        ...SOURCE,
        'src/app/bin.ts': "import { missing } from 'probe-kit';\n\nprocess.stdout.write(missing);\n",
      });

      assert.strictEqual(run.exitCode, 3);
      assert.include(run.stderr, 'probe could not load its source: SyntaxError');
      assert.include(run.stderr, 'Fix: Run `npm run build` and run the command again.\n');
    });
  });
});
