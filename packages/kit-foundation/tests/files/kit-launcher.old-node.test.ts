import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Option } from 'effect';

import { NODE_ADVICE } from '#tests/helpers/node-advice.ts';
import { oldNode } from '#tests/helpers/old-node.ts';
import { BUNDLE, CUT_OFF_BUNDLE, PUBLISHED, runProbeOn, SOURCE, type Texts } from '#tests/helpers/probe-kit.ts';

/**
 * The version {@link SIMULATED_NODE} reports.
 */
const SIMULATED_VERSION = '22.13.0';

/**
 * The Node.js that runs the suite, made to report an old version and to lack `registerHooks` of `node:module` as that
 * version does.
 */
const SIMULATED_NODE = {
  executable: 'node',
  options: [`--import=data:text/javascript,import nodeModule from 'node:module';delete nodeModule.registerHooks;Object.defineProperty(process,'versions',{value:{...process.versions,node:'${SIMULATED_VERSION}'}})`],
};

/**
 * A launch of the probe kit: its files and variables, and what a test's title calls it.
 */
interface Launch {
  readonly env: Texts<string>;
  readonly files: Texts<string>;
  readonly launch: string;
}

/**
 * The launches that end on a Node.js too old for the kit before anything of the kit runs: every one that no built
 * bundle answers.
 */
const REFUSED_LAUNCHES: readonly Launch[] = [
  {
    env: {
      MICROEINHUNDERT_SOURCE: 'true',
    },
    files: SOURCE,
    launch: 'MICROEINHUNDERT_SOURCE=true asks for the source',
  },
  {
    env: {},
    files: SOURCE,
    launch: 'the bundle is not built and there is a source',
  },
  {
    env: {},
    files: PUBLISHED,
    launch: 'the bundle is not built and there is no source',
  },
  {
    env: {},
    files: {
      ...PUBLISHED,
      'dist/cli.mjs': CUT_OFF_BUNDLE,
    },
    launch: 'the bundle cannot be loaded',
  },
];

/**
 * What a run of the probe on a Node.js too old for it answers: its failure code and one line that names both versions
 * and how to get the right one.
 */
const refusedOn = (version: string) => {
  return [3, '', `probe cannot run here: it needs Node.js 26 or newer, and found Node.js ${version}. ${NODE_ADVICE}\n`];
};

layer(NodeServices.layer)('The kit launcher on a Node.js too old for the kit', (it) => {
  it.effect.each(REFUSED_LAUNCHES)('ends with the kit’s failure code and one line that names both versions where $launch', ({ env, files }) => {
    return Effect.gen(function* () {
      const run = yield* runProbeOn(SIMULATED_NODE, files, env);

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], refusedOn(SIMULATED_VERSION));
    });
  });

  it.effect('leaves the answer to the bundle where it is built, whose own check knows how each command answers', () => {
    return Effect.gen(function* () {
      const run = yield* runProbeOn(
        SIMULATED_NODE,
        {
          ...SOURCE,
          'dist/cli.mjs': BUNDLE,
        },
        {},
      );

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [0, 'bundle: check\n', '']);
    });
  });

  // An old Node.js itself, which alone shows that the launcher parses and links there. It is skipped on a machine that
  // has none (`tests/helpers/old-node.ts`).
  it.effect.skipIf(Option.isNone(oldNode()))('answers the same on an old Node.js this machine has', () => {
    return Effect.gen(function* () {
      const { executable, version } = yield* Effect.fromOption(oldNode());

      const answers = yield* Effect.forEach(
        REFUSED_LAUNCHES,
        Effect.fnUntraced(function* ({ env, files }) {
          const run = yield* runProbeOn(
            {
              executable,
              options: [],
            },
            files,
            env,
          );

          return [run.exitCode, run.stdout, run.stderr];
        }),
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(
        answers,
        Array.map(REFUSED_LAUNCHES, () => {
          return refusedOn(version);
        }),
      );
    });
  });
});
