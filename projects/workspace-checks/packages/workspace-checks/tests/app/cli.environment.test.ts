import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { CLEAN } from '#tests/helpers/bin-repositories.ts';
import { type BinLaunch, binRepository, runBin } from '#tests/helpers/bundled-bin.ts';

/**
 * A platform and Node version a run of the bin reports in place of the machine's (`process.platform`,
 * `process.versions.node`).
 */
interface SimulatedEnvironment {
  readonly node: string;
  readonly platform: string;
}

/**
 * A launch of the bin whose Node loads, before the bin, a module that makes the process report the given platform and
 * Node version.
 */
const launchOn = (environment: SimulatedEnvironment): BinLaunch => {
  return {
    env: {},
    nodeOptions: [`--import=data:text/javascript,Object.defineProperty(process,'platform',{value:'${environment.platform}'});Object.defineProperty(process,'versions',{value:{...process.versions,node:'${environment.node}'}})`],
  };
};

layer(NodeServices.layer)('Bundled bin in an unsupported environment', (it) => {
  it.effect.each([
    {
      advice: '',
      case: 'Windows',
      node: '26.13.1',
      platform: 'win32',
    },
    {
      advice: ' To fix it, quit the app that ran this command and open it again, or start the app or the command from a shell whose `node -v` says 26 or newer.',
      case: 'a Node older than 26',
      node: '25.9.0',
      platform: 'linux',
    },
  ])('refuses to run on $case with 2, saying what it needs and what it found, before it loads the configuration', ({ advice, node, platform }) => {
    return Effect.gen(function* () {
      const root = yield* binRepository(CLEAN);

      const run = yield* runBin(
        root,
        ['check'],
        launchOn({
          node,
          platform,
        }),
      );

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [2, '', `workspace-checks cannot run here: it needs macOS or Linux and Node.js 26 or newer, and found ${platform} with Node.js ${node}.${advice}\n`]);
    });
  });

  it.effect('runs as usual on the oldest Node it supports on macOS', () => {
    return Effect.gen(function* () {
      const root = yield* binRepository(CLEAN);

      const run = yield* runBin(
        root,
        ['check'],
        launchOn({
          node: '26.0.0',
          platform: 'darwin',
        }),
      );

      assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [0, 'workspace-checks check passed: 2 Checks ran, 0 Violations found, every one in the baseline.\n', '']);
    });
  });
});
