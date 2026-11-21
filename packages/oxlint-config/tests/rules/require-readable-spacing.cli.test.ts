import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Path, Schema } from 'effect';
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
const makeProbe = Effect.fn('makeProbe')(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* fileSystem.makeTempDirectoryScoped({
    prefix: 'readable-spacing-',
  });

  const config = path.join(root, 'oxlint.json');
  const first = path.join(root, 'first.ts');
  const second = path.join(root, 'second.ts');
  const specifier = path.resolve('src/studio-plugin.ts');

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
  yield* fileSystem.writeFileString(first, DOCUMENTED_BINDINGS);
  yield* fileSystem.writeFileString(second, GROUPED_BINDINGS);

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
  });
};

/**
 * Exit code of an Oxlint run on the probe files.
 */
const lintExitCode = Effect.fn('lintExitCode')(function* (probe: Probe, flags: readonly string[]) {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  return yield* spawner.exitCode(oxlint(probe, flags));
});

/**
 * Current contents of both probe files.
 */
const probeContents = Effect.fn('probeContents')(function* (probe: Probe) {
  const fileSystem = yield* FileSystem.FileSystem;

  return [yield* fileSystem.readFileString(probe.first), yield* fileSystem.readFileString(probe.second)];
});

/**
 * Probe contents after the spacing fix.
 */
const FIXED_CONTENTS = ['export const a = 1;\n\n/** Attached to b. */\nexport const b = 2;\n', 'export function f() {\nconst a = 1;\nconst b = 2;\n\nreturn a + b;\n}\n'];

layer(NodeServices.layer)('studio/require-readable-spacing through the Oxlint CLI', (it) => {
  it.effect('rejects unspaced statements in multiple files', () => {
    return Effect.gen(function* () {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
      const probe = yield* makeProbe();
      const exitCode = yield* lintExitCode(probe, []);

      const output = yield* spawner.string(oxlint(probe, []), {
        includeStderr: true,
      });

      assert.strictEqual(exitCode, 1);
      assert.match(output, /require-readable-spacing/u);
    });
  });

  it.effect('fixes multiple files and leaves them stable', () => {
    return Effect.gen(function* () {
      const probe = yield* makeProbe();
      const fixExitCode = yield* lintExitCode(probe, ['--fix']);
      const fixedContents = yield* probeContents(probe);
      const recheckExitCode = yield* lintExitCode(probe, []);
      const refixExitCode = yield* lintExitCode(probe, ['--fix']);
      const refixedContents = yield* probeContents(probe);

      assert.strictEqual(fixExitCode, 0);
      assert.deepStrictEqual(fixedContents, FIXED_CONTENTS);
      assert.strictEqual(recheckExitCode, 0);
      assert.strictEqual(refixExitCode, 0);
      assert.deepStrictEqual(refixedContents, FIXED_CONTENTS);
    });
  });
});
