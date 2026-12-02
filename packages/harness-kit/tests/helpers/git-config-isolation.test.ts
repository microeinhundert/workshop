import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Config, Duration, Effect, FileSystem } from 'effect';
import { ChildProcess } from 'effect/process';

/**
 * A global git configuration as a developer's or a CI runner's home folder may hold it.
 */
const MACHINE_CONFIG = '[alias]\n\tleaked = status\n[push]\n\tnegotiate = true\n';

layer(NodeServices.layer)('Git isolation of the test run', (it) => {
  it.effect('gives every git the run spawns an empty global configuration of its own and no system one, never /dev/null', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const globalConfig = yield* Config.String('GIT_CONFIG_GLOBAL');
      const noSystem = yield* Config.String('GIT_CONFIG_NOSYSTEM');
      const text = yield* fileSystem.readFileString(globalConfig);

      assert.notStrictEqual(globalConfig, '/dev/null');
      assert.deepStrictEqual([noSystem, text], ['1', '']);
    });
  });

  it.effect("keeps a global setting of the machine's out of a git the code under test spawns", () => {
    return Effect.gen(function* () {
      const home = yield* temporaryDirectory({
        '.gitconfig': MACHINE_CONFIG,
      });

      const run = yield* runProcess(
        ChildProcess.make('git', ['config', '--get', 'alias.leaked'], {
          cwd: home,
          env: {
            HOME: home,
            XDG_CONFIG_HOME: home,
          },
          extendEnv: true,
          forceKillAfter: Duration.seconds(1),
          stdin: 'ignore',
        }),
      );

      assert.deepStrictEqual([run.exitCode, run.stdout], [1, '']);
    });
  });
});
