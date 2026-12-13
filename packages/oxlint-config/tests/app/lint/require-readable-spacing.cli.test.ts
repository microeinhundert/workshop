import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, FileSystem, Path, Schema } from 'effect';

import { oxlintRun } from '#tests/helpers/oxlint-probe.ts';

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
 * Function whose final return needs a blank line after the binding group, and a module block whose interface needs one
 * after the binding. Oxlint's RuleTester cannot hold the module block: since Oxlint 1.97 its lookup of a diagnostic's
 * node throws on the `attributes` a module declaration leaves undefined, while the CLI reports and fixes it.
 */
const GROUPED_BINDINGS = 'export function f() {\nconst a = 1;\nconst b = 2;\nreturn a + b;\n}\n\ndeclare module "a" {\nconst a: string;\ninterface B {}\n}\n';

/**
 * Paths of the temporary Oxlint configuration and the two modules it lints.
 */
interface Probe {
  readonly config: string;
  readonly first: string;
  readonly second: string;
}

/**
 * The texts of the two probe modules.
 */
type ProbeTexts = readonly [first: string, second: string];

/**
 * Probe modules that violate the spacing rule.
 */
const UNSPACED_TEXTS: ProbeTexts = [DOCUMENTED_BINDINGS, GROUPED_BINDINGS];

/**
 * Probe directory with a spacing-only Oxlint configuration and two modules with the given texts.
 */
const makeProbe = Effect.fn('makeProbe')(function* ([firstText, secondText]: ProbeTexts) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* fileSystem.makeTempDirectoryScoped({
    prefix: 'readable-spacing-',
  });

  const config = path.join(root, 'oxlint.json');
  const first = path.join(root, 'first.ts');
  const second = path.join(root, 'second.ts');
  const specifier = path.join(import.meta.dirname, '..', '..', '..', 'src', 'app', 'plugin.ts');

  const configText = yield* Schema.encodeEffect(OxlintConfig)({
    jsPlugins: [
      {
        name: 'house',
        specifier,
      },
    ],
    rules: {
      'house/require-readable-spacing': 'error',
    },
  });

  yield* fileSystem.writeFileString(config, configText);
  yield* fileSystem.writeFileString(first, firstText);
  yield* fileSystem.writeFileString(second, secondText);

  return {
    config,
    first,
    second,
  };
});

/**
 * Exit code and printed report of one Oxlint run on the probe files, with extra flags such as `--fix`. Each start loads
 * the whole plugin, so a case runs Oxlint once.
 */
const lintRun = (probe: Probe, flags: readonly string[]) => {
  return oxlintRun(['--config', probe.config, ...flags, probe.first, probe.second]);
};

/**
 * Current contents of both probe files.
 */
const probeContents = Effect.fn('probeContents')(function* (probe: Probe) {
  const fileSystem = yield* FileSystem.FileSystem;

  const contents: ProbeTexts = [yield* fileSystem.readFileString(probe.first), yield* fileSystem.readFileString(probe.second)];

  return contents;
});

/**
 * How long a case may run: one Oxlint start takes under a second on an idle machine and a few on a loaded one.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(15));

/**
 * Probe contents after the spacing fix.
 */
const FIXED_CONTENTS: ProbeTexts = ['export const a = 1;\n\n/** Attached to b. */\nexport const b = 2;\n', 'export function f() {\nconst a = 1;\nconst b = 2;\n\nreturn a + b;\n}\n\ndeclare module "a" {\nconst a: string;\n\ninterface B {}\n}\n'];

layer(NodeServices.layer)('house/require-readable-spacing through the Oxlint CLI', (it) => {
  it.effect(
    'rejects unspaced statements in multiple files',
    () => {
      return Effect.gen(function* () {
        const probe = yield* makeProbe(UNSPACED_TEXTS);
        const run = yield* lintRun(probe, []);

        assert.strictEqual(run.exitCode, 1);
        assert.match(run.output, /require-readable-spacing/u);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'fixes multiple files',
    () => {
      return Effect.gen(function* () {
        const probe = yield* makeProbe(UNSPACED_TEXTS);
        const fix = yield* lintRun(probe, ['--fix']);
        const fixedContents = yield* probeContents(probe);

        assert.strictEqual(fix.exitCode, 0);
        assert.deepStrictEqual(fixedContents, FIXED_CONTENTS);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'leaves fixed files as they are',
    () => {
      return Effect.gen(function* () {
        const probe = yield* makeProbe(FIXED_CONTENTS);
        const refix = yield* lintRun(probe, ['--fix']);
        const refixedContents = yield* probeContents(probe);

        assert.strictEqual(refix.exitCode, 0);
        assert.deepStrictEqual(refixedContents, FIXED_CONTENTS);
      });
    },
    CASE_TIMEOUT,
  );
});
