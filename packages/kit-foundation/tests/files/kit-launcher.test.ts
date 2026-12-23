import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, Record, Struct } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * The stand-in of a probe kit, as a kit's `bin/<kit>.mjs` is: it hands the launcher the kit's name, build and failure
 * code.
 */
const STAND_IN = "import { launchKit } from './kit-launcher.mjs';\n\nawait launchKit({ build: '`npm run build`', failureExitCode: 3, name: 'probe' });\n";

/**
 * A bundle that answers with where it runs from and its arguments.
 */
const BUNDLE = "process.stdout.write('bundle: ' + process.argv.slice(2).join(' ') + '\\n');\n";

/**
 * A bundle cut off half-way, as a build stopped half-way leaves it.
 */
const CUT_OFF_BUNDLE = 'export const truncated = (';

/**
 * A module that throws a value without a prototype while it loads, which has no conversion to a text.
 */
const UNTELLING_MODULE = "throw Object.create(null, { code: { enumerable: true, value: 'ENOLOAD' } });\n";

/**
 * How the launcher tells the value {@link UNTELLING_MODULE} throws.
 */
const THROWN = "[Object: null prototype] { code: 'ENOLOAD' }";

/**
 * The probe kit's manifest and source, laid out as a kit is in its repository: the bin's source answers from a module
 * it imports by the kit's own name, which reaches `src/` only under the export condition the launcher adds.
 */
const SOURCE = {
  // JSON as text, since the order of an export's conditions is what Node matches them in: `default` comes last.
  'package.json': '{"name":"probe-kit","type":"module","exports":{".":{"microeinhundert-source":"./src/app/entry.ts","default":"./dist/entry.mjs"}}}\n',
  'src/app/bin.ts': "import { origin } from 'probe-kit';\n\nprocess.stdout.write(origin + ': ' + process.argv.slice(2).join(' ') + '\\n');\n",
  'src/app/entry.ts': "export const origin: string = 'source';\n",
};

/**
 * The manifest of the probe kit as it is published, without its source.
 */
const PUBLISHED = {
  'package.json': '{"name":"probe-kit","type":"module"}\n',
};

/**
 * Texts by name: the files of a layout by path, or the variables of a run.
 */
type Texts<Value> = { readonly [Key in string]: Value };

/**
 * Lays out the probe kit with the given files, the launcher copied into its `bin/` beside the stand-in, and runs the
 * stand-in with `check` and the given variables.
 */
const runProbe = Effect.fnUntraced(function* (files: Texts<string>, env: Texts<string | undefined> = {}) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const launcher = path.resolve(import.meta.dirname, '../../src/app/kit-launcher.mjs');

  const root = yield* temporaryDirectory({
    ...files,
    'bin/probe.mjs': STAND_IN,
  });

  yield* fileSystem.copyFile(launcher, path.join(root, 'bin', 'kit-launcher.mjs'));

  return yield* runProcess(
    ChildProcess.make('node', [path.join(root, 'bin', 'probe.mjs'), 'check'], {
      cwd: root,
      // A run is told only what the case sets: the source variable of the shell that runs the suite is left out.
      env: Struct.assign(Record.fromEntries([['MICROEINHUNDERT_SOURCE', undefined]]), env),
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
});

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
