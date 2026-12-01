import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Path, Schema, Stream, String, Tuple } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * Oxlint configuration that enables only the spacing rule from the project's plugin entry point.
 */
const OxlintConfig = Schema.fromJsonString(
  Schema.Struct({
    jsPlugins: Schema.Array(
      Schema.Struct({
        name: Schema.String,
        specifier: Schema.String,
      }),
    ),
    rules: Schema.Record(Schema.String, Schema.String),
  }),
);

/**
 * Module whose documented binding needs a blank line before its comment.
 */
const DOCUMENTED_BINDINGS = 'export const a = 1;\n/** Attached to b. */\nexport const b = 2;\n';

/**
 * Function whose final return needs a blank line after the binding group.
 */
const GROUPED_BINDINGS = 'export function f() {\nconst a = 1;\nconst b = 2;\nreturn a + b;\n}\n';

/**
 * Paths of the temporary Oxlint configuration and the two modules it lints.
 */
interface Probe {
  readonly config: string;
  readonly first: string;
  readonly second: string;
}

/**
 * Probe directory with a spacing-only Oxlint configuration and two modules that violate it.
 */
const makeProbe = Effect.fn('makeProbe')(function* (contents: readonly [string, string]) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* fileSystem.makeTempDirectoryScoped({
    prefix: 'readable-spacing-',
  });

  const config = path.join(root, 'oxlint.json');
  const first = path.join(root, 'first.ts');
  const second = path.join(root, 'second.ts');
  const specifier = path.join(import.meta.dirname, '..', '..', '..', 'src', 'app', 'studio-plugin.ts');

  const configText = yield* Schema.encodeEffect(OxlintConfig)({
    jsPlugins: [
      {
        name: 'studio',
        specifier,
      },
    ],
    rules: {
      'studio/require-readable-spacing': 'error',
    },
  });

  yield* fileSystem.writeFileString(config, configText);
  yield* fileSystem.writeFileString(first, contents[0]);
  yield* fileSystem.writeFileString(second, contents[1]);

  return {
    config,
    first,
    second,
  };
});

/**
 * How long Oxlint gets to stop before it is killed.
 */
const OXLINT_SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * Oxlint invocation on the probe files, with extra flags such as `--fix`.
 */
const oxlint = (probe: Probe, flags: readonly string[]) => {
  return ChildProcess.make('oxlint', ['--config', probe.config, ...flags, probe.first, probe.second], {
    forceKillAfter: OXLINT_SHUTDOWN_GRACE,
    stdin: 'ignore',
  });
};

/**
 * Everything a stream of Oxlint output carried, as text.
 */
const collectText = (stream: ChildProcessSpawner.ChildProcessHandle['stdout']) => {
  return stream.pipe(Stream.decodeText, Stream.mkString);
};

/**
 * Exit code and printed report of one Oxlint run on the probe files: one process per run, since each start loads the
 * whole plugin and a workspace under load runs few of them within the case limit.
 */
const lintRun = Effect.fn('lintRun')(function* (probe: Probe, flags: readonly string[]) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const handle = yield* childProcessSpawner.spawn(oxlint(probe, flags));

  const [stdout, stderr] = yield* Effect.all([collectText(handle.stdout), collectText(handle.stderr)], {
    concurrency: 2,
  });

  const exitCode = yield* handle.exitCode;

  return {
    exitCode,
    output: String.concat(stdout, stderr),
  };
}, Effect.scoped);

/**
 * Current contents of both probe files.
 */
const probeContents = Effect.fn('probeContents')(function* (probe: Probe) {
  const fileSystem = yield* FileSystem.FileSystem;

  const first = yield* fileSystem.readFileString(probe.first);
  const second = yield* fileSystem.readFileString(probe.second);

  return Tuple.make(first, second);
});

/**
 * Probe contents after the spacing fix.
 */
const FIXED_CONTENTS = Tuple.make('export const a = 1;\n\n/** Attached to b. */\nexport const b = 2;\n', 'export function f() {\nconst a = 1;\nconst b = 2;\n\nreturn a + b;\n}\n');

/**
 * Probe contents that violate the rule.
 */
const UNFIXED_CONTENTS = Tuple.make(DOCUMENTED_BINDINGS, GROUPED_BINDINGS);

layer(NodeServices.layer)('studio/require-readable-spacing through the Oxlint CLI', (it) => {
  it.effect('rejects unspaced statements in multiple files', () => {
    return Effect.gen(function* () {
      const probe = yield* makeProbe(UNFIXED_CONTENTS);
      const run = yield* lintRun(probe, []);

      assert.strictEqual(run.exitCode, 1);
      assert.match(run.output, /require-readable-spacing/u);
    });
  });

  it.effect('fixes multiple files', () => {
    return Effect.gen(function* () {
      const probe = yield* makeProbe(UNFIXED_CONTENTS);
      const fix = yield* lintRun(probe, ['--fix']);
      const fixedContents = yield* probeContents(probe);

      assert.strictEqual(fix.exitCode, 0);
      assert.deepStrictEqual(fixedContents, FIXED_CONTENTS);
    });
  });

  it.effect('leaves fixed files stable', () => {
    return Effect.gen(function* () {
      const probe = yield* makeProbe(FIXED_CONTENTS);
      const refix = yield* lintRun(probe, ['--fix']);
      const refixedContents = yield* probeContents(probe);

      assert.strictEqual(refix.exitCode, 0);
      assert.deepStrictEqual(refixedContents, FIXED_CONTENTS);
    });
  });
});
