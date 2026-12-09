import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Layer, Option, Path, pipe, Result, String } from 'effect';

import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { checkoutAt, inMemorySessionState } from '#src/features/testing/api/in-memory-session-state.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { runHook } from '#src/features/testing/lib/hook-run.ts';
import { configProject } from '#tests/helpers/config-files.ts';
import { repositoryText } from '#tests/helpers/repository-files.ts';

/*
 * These cases run the kit's hook under the repository's own `harness.config.ts` rather than read the file's fields: the
 * verifier's allow-list is three Policies whose options only mean something together, as the hook combines them (the
 * allowed commands, the npm and node arguments each refuses, the default), so the hook's decision on each command is
 * the behaviour under test, and a change to the configuration that lets the verifier write fails them.
 */

/**
 * The folder the stand-in calls work in.
 */
const REPOSITORY = '/work/repository';

/**
 * What the verifier reads when a command is refused.
 */
const VERIFIER_FIX = 'Fix: The verifier only runs: npm run check|lint|typecheck|test|fmt:check|boundaries, with no option but --filter and --; git status|diff|log|show, without --output; node -v.';

/**
 * The path of a temporary project's copy of the repository's configuration, which imports the kit's build as the
 * repository does.
 */
const repositoryConfig = Effect.fnUntraced(function* () {
  const path = yield* Path.Path;
  const config = yield* repositoryText('harness.config.ts');

  const root = yield* configProject({
    'harness.config.ts': config,
  });

  return path.join(root, 'harness.config.ts');
});

/**
 * A Bash call of the given agent with the given command.
 */
const agentCall = (agentType: string, command: string) => {
  return HookInputSchema.cases.PreToolUse.make({
    ...preToolUse(command),
    agentType: Option.some(agentType),
  });
};

/**
 * The run of the hook on a verifier call of each given command, under the repository's configuration.
 */
const verifierRuns = Effect.fnUntraced(function* (commands: readonly string[]) {
  const config = yield* repositoryConfig();

  return yield* Effect.forEach(
    commands,
    (command) => {
      return runHook(config, agentCall('verifier', command));
    },
    {
      concurrency: 1,
    },
  );
});

layer(Layer.merge(NodeServices.layer, inMemorySessionState([checkoutAt(REPOSITORY, 'main')])), {
  buildPerTest: true,
  // A live clock, since the hook runs the configuration's Policies against real time.
  excludeTestServices: true,
})("The repository's own configuration", (it) => {
  it.effect('lets the verifier run the checks, read-only git commands and node -v', () => {
    return Effect.gen(function* () {
      const commands = [
        'npm run check',
        'npm run lint',
        'npm run typecheck',
        'npm run fmt:check',
        'npm run boundaries',
        'npm run test -- --filter=@acme/site',
        'npm run test -- --filter @microeinhundert/harness-kit -- tests/app/cli.test.ts',
        '  npm run check\n',
        'git status',
        'git diff --stat HEAD~1',
        'git log --oneline -5',
        'git show HEAD',
        'node -v',
        'node --version',
      ];

      const runs = yield* verifierRuns(commands);

      const exits = Array.map(runs, ({ exitCode }) => {
        return exitCode;
      });

      assert.deepStrictEqual(exits, Array.replicate(0, commands.length));
    });
  });

  it.effect('refuses the verifier every other command, a file write, a chain, a variable set, git --output, git push and node -e, naming the commands it may run', () => {
    return Effect.gen(function* () {
      const commands = [
        'npm run fmt',
        'npm install',
        'npm run check; rm -rf apps',
        'npm run check && git commit -am checked',
        'npm run check > checks.txt',
        'npm run test -- --filter=$(touch marker)',
        'npm run lint -- -- --fix',
        'npm run lint -- --fix',
        'npm run test -- -- -u',
        'npm run test -- --update',
        'npm run check -- --graph=graph.svg',
        'npm run check -- --graph',
        'npm run -s fmt:check -- --write',
        'git diff --output=changes.txt',
        'git diff --output changes.txt',
        'git checkout main',
        'git push',
        'rm -rf node_modules',
        'export PATH=/tmp/bin:$PATH && npm run check',
        'PATH=/tmp/bin npm run check',
        'NODE_OPTIONS=--require=/tmp/x.js npm run check',
        'node script.js',
        "node -e 'require(1)'",
      ];

      const runs = yield* verifierRuns(commands);

      const refusedWithoutFix = Array.filterMap(Array.zip(commands, runs), ([command, { exitCode, stderr }]) => {
        if (exitCode === 2 && pipe(stderr, String.includes(VERIFIER_FIX))) {
          return Result.failVoid;
        }

        return Result.succeed(`${command}: exit ${exitCode}`);
      });

      assert.deepStrictEqual(refusedWithoutFix, []);
    });
  });

  it.effect('leaves every other agent and the main session to the kit’s own Policies', () => {
    return Effect.gen(function* () {
      const config = yield* repositoryConfig();
      const main = yield* runHook(config, preToolUse('npm install'));
      const other = yield* runHook(config, agentCall('worker', 'npm install'));

      assert.deepStrictEqual([main.exitCode, other.exitCode], [0, 0]);
    });
  });
});
