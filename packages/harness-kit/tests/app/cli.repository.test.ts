import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, Layer, Option, Path, Schema } from 'effect';

import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { checkoutAt, inMemorySessionState } from '#src/features/testing/api/in-memory-session-state.ts';
import { hookPayloadOf, preToolUse, sessionStartIn } from '#src/features/testing/lib/hook-payloads.ts';
import { runHook } from '#src/features/testing/lib/hook-run.ts';
import { runBundledBinIn } from '#tests/helpers/bundled-bin.ts';
import { configProject } from '#tests/helpers/config-files.ts';

/**
 * The configuration of the repository the kit is built in (ADR 0009), four folders above this file's folder: its hooks
 * run this bin, so its behaviour is checked here until the kit moves out.
 */
const REPOSITORY_CONFIG = ['..', '..', '..', '..', 'harness.config.ts'];

/**
 * The repository's root manifest, beside its configuration.
 */
const REPOSITORY_MANIFEST = ['..', '..', '..', '..', 'package.json'];

/**
 * The part of the root manifest that declares the packages the root's own modules import.
 */
const RootManifestSchema = Schema.fromJsonString(
  Schema.Struct({
    dependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
    devDependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
    name: Schema.String,
    peerDependencies: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
  }),
);

/**
 * The folder the stand-in calls work in.
 */
const REPOSITORY = '/work/repository';

/**
 * What the verifier reads when a command is refused.
 */
const VERIFIER_FIX = 'Fix: The verifier only runs: npm run check|lint|typecheck|test|fmt:check|boundaries, with no option but --filter and --; git status|diff|log|show, without --output; node -v.';

/**
 * A temporary project holding the repository's configuration, which imports the kit's build as the repository does.
 */
const repositoryProject = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const config = yield* fileSystem.readFileString(path.join(import.meta.dirname, ...REPOSITORY_CONFIG));

  return yield* configProject({
    'harness.config.ts': config,
  });
});

/**
 * A Bash call of the verifier subagent with the given command.
 */
const verifierCall = (command: string) => {
  return HookInputSchema.cases.PreToolUse.make({
    ...preToolUse(command),
    agentType: Option.some('verifier'),
  });
};

/**
 * The exit code of each verifier call of the given commands, under the repository's configuration.
 */
const verifierExits = Effect.fnUntraced(function* (commands: readonly string[]) {
  const path = yield* Path.Path;
  const root = yield* repositoryProject();

  return yield* Effect.forEach(
    commands,
    (command) => {
      return Effect.map(runHook(path.join(root, 'harness.config.ts'), verifierCall(command)), ({ exitCode }) => {
        return exitCode;
      });
    },
    {
      concurrency: 1,
    },
  );
});

layer(Layer.merge(NodeServices.layer, inMemorySessionState([checkoutAt(REPOSITORY, 'main')])), {
  buildPerTest: true,
})("The repository's own configuration", (it) => {
  it.effect('imports the kit by a name the root manifest declares as a peer, the host it runs in, which keeps the kit out of every package’s dependencies', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const config = yield* fileSystem.readFileString(path.join(import.meta.dirname, ...REPOSITORY_CONFIG));
      const manifest = yield* Effect.flatMap(fileSystem.readFileString(path.join(import.meta.dirname, ...REPOSITORY_MANIFEST)), Schema.decodeEffect(RootManifestSchema));

      assert.include(config, "from '@microeinhundert/harness-kit';");
      assert.deepStrictEqual(manifest.peerDependencies, {
        '@microeinhundert/harness-kit': '*',
      });
      assert.notProperty(manifest.devDependencies ?? {}, '@microeinhundert/harness-kit');
      assert.notProperty(manifest.dependencies ?? {}, '@microeinhundert/harness-kit');
    });
  });

  it.effect('lets the verifier run the checks, read-only git commands and node -v', () => {
    return Effect.gen(function* () {
      const commands = [
        'npm run check',
        'npm run lint',
        'npm run typecheck',
        'npm run fmt:check',
        'npm run boundaries',
        'npm run test -- --filter=@studio/site',
        'npm run test -- --filter @microeinhundert/harness-kit -- tests/app/cli.test.ts',
        '  npm run check\n',
        'git status',
        'git diff --stat HEAD~1',
        'git log --oneline -5',
        'git show HEAD',
        'node -v',
        'node --version',
      ];

      const exits = yield* verifierExits(commands);

      assert.deepStrictEqual(exits, Array.replicate(0, commands.length));
    });
  });

  it.effect('refuses the verifier every other command, a file write, a variable set and git --output, naming the commands it may run', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repositoryProject();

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

      const runs = yield* Effect.forEach(
        commands,
        (command) => {
          return runHook(path.join(root, 'harness.config.ts'), verifierCall(command));
        },
        {
          concurrency: 1,
        },
      );

      const exits: readonly number[] = Array.map(runs, ({ exitCode }) => {
        return exitCode;
      });

      assert.deepStrictEqual(exits, Array.replicate(2, commands.length));

      Array.forEach(runs, ({ stderr }) => {
        assert.include(stderr, VERIFIER_FIX);
      });
    });
  });

  it.effect('leaves every other agent and the main session to the kit’s own Policies', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repositoryProject();
      const main = yield* runHook(path.join(root, 'harness.config.ts'), preToolUse('npm install'));

      const other = yield* runHook(
        path.join(root, 'harness.config.ts'),
        HookInputSchema.cases.PreToolUse.make({
          ...preToolUse('npm install'),
          agentType: Option.some('worker'),
        }),
      );

      assert.deepStrictEqual([main.exitCode, other.exitCode], [0, 0]);
    });
  });

  it.effect('runs the session-start checks in the bundled bin: CodeGraph, every workspace package a checkout loads whatever its scope, and the worktree', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* repositoryProject();

      yield* fileSystem.makeDirectory(path.join(root, '.git'));
      yield* fileSystem.writeFileString(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/main\n');

      yield* fileSystem.makeDirectory(path.join(root, 'packages', 'other'), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(root, 'packages', 'other', 'package.json'), '{"name":"@acme/other"}');

      const run = yield* runBundledBinIn(root, ['hook', 'SessionStart'], hookPayloadOf(sessionStartIn(root)));

      assert.strictEqual(run.exitCode, 0);
      assert.include(run.stdout, 'npm ci');
      assert.include(run.stdout, '`@acme/other` is not installed');
    });
  });
});
