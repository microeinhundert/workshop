import { assert, layer } from '@effect/vitest';
import { readJson, temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Array, Effect, FileSystem, Option, Path, Record, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { SettingsFileSchema } from '#src/features/settings/model/hook-settings.ts';
import { inProject } from '#tests/helpers/config-files.ts';
import { runHarnessKit } from '#tests/helpers/harness-kit-run.ts';
import { managerCheckout } from '#tests/helpers/package-manager-checkouts.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A JSON configuration with a Policy on Bash before a tool call, which a project needs no installed kit to load.
 */
const JSON_GUARD_CONFIG = {
  policies: [
    {
      id: 'npm-only',
      options: {
        preset: 'npm',
      },
      use: 'command-policy',
    },
  ],
};

/**
 * The lockfile pnpm writes.
 */
const PNPM_LOCK = "lockfileVersion: '9.0'\n";

/**
 * The command line run as a hook of the project in the given folder, on the given arguments.
 */
const harnessKitIn = (root: string, args: readonly string[]) => {
  return runHarnessKit(args, Effect.succeed('')).pipe(inProject(root));
};

/**
 * Reads a settings file's JSON.
 */
const decodeSettings = Schema.decodeUnknownEffect(SettingsFileSchema);

/**
 * The commands of the `PreToolUse` entries of the project's `.claude/settings.json`.
 */
const preToolUseCommands = Effect.fn('preToolUseCommands')(function* (root: string) {
  const json = yield* readJson(root, '.claude/settings.json');
  const settings = yield* decodeSettings(json);
  const groups = Option.getOrElse(Record.get(settings.hooks ?? {}, 'PreToolUse'), Array.empty);

  return Array.flatMap(groups, (group) => {
    return Array.getSomes(
      Array.map(group.hooks, (handler) => {
        return Option.fromUndefinedOr(handler.command);
      }),
    );
  });
});

// A test console per case, so each reads only what its own run printed.
layer(SESSION_STATE_LAYER, {
  buildPerTest: true,
})('Settings command under each package manager', (it) => {
  it.effect('runs the kit from pnpm’s hidden module folder where only pnpm links it there', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* managerCheckout('pnpm', {
        'harness.config.json': JSON_GUARD_CONFIG,
      });

      const hidden = path.join(root, 'node_modules', '.pnpm', 'node_modules', '@studio');
      yield* fileSystem.makeDirectory(hidden, {
        recursive: true,
      });
      yield* fileSystem.symlink(path.join(import.meta.dirname, '..', '..', '..'), path.join(hidden, 'harness-kit'));

      yield* harnessKitIn(root, ['settings', 'sync']);
      yield* harnessKitIn(root, ['settings', 'check']);

      const commands = yield* preToolUseCommands(root);
      const printed = yield* TestConsole.logLines;
      assert.deepStrictEqual(commands, [
        '[ -f "$CLAUDE_PROJECT_DIR/node_modules/.pnpm/node_modules/@studio/harness-kit/dist/cli.mjs" ] || { echo "harness-kit is not built, so its hooks do not run: install the dependencies with pnpm install --frozen-lockfile."; exit 0; }; node --min-semi-space-size=16 "$CLAUDE_PROJECT_DIR/node_modules/.pnpm/node_modules/@studio/harness-kit/dist/cli.mjs" hook PreToolUse || exit 2',
      ]);
      assert.notInclude(String(printed), 'yet, which the hook entries run');
    });
  });

  it.effect('names the project’s install command when the kit is not installed yet, and still writes the entries', () => {
    return Effect.gen(function* () {
      const root = yield* managerCheckout('bun', {
        'harness.config.json': JSON_GUARD_CONFIG,
      });

      yield* harnessKitIn(root, ['settings', 'sync']);

      const printed = yield* TestConsole.logLines;
      const commands = yield* preToolUseCommands(root);
      assert.include(String(printed), `${root} has no node_modules/@studio/harness-kit/dist/cli.mjs yet, which the hook entries run: run \`bun install --frozen-lockfile\` there before the hooks run.`);
      assert.deepStrictEqual(commands, [
        '[ -f "$CLAUDE_PROJECT_DIR/node_modules/@studio/harness-kit/dist/cli.mjs" ] || { echo "harness-kit is not built, so its hooks do not run: install the dependencies with bun install --frozen-lockfile."; exit 0; }; node --min-semi-space-size=16 "$CLAUDE_PROJECT_DIR/node_modules/@studio/harness-kit/dist/cli.mjs" hook PreToolUse || exit 2',
      ]);
    });
  });

  it.effect('refuses to sync a project whose lockfiles belong to several package managers, naming them and the fix', () => {
    return Effect.gen(function* () {
      const root = yield* managerCheckout('npm', {
        'harness.config.json': JSON_GUARD_CONFIG,
        'pnpm-lock.yaml': PNPM_LOCK,
      });

      yield* Effect.flip(harnessKitIn(root, ['settings', 'sync']));

      const lines = yield* TestConsole.errorLines;
      const message = String(lines);
      assert.include(message, 'holds the lockfiles of several package managers (package-lock.json, pnpm-lock.yaml)');
      assert.include(message, 'Fix: Remove the lockfiles');
    });
  });

  it.effect('refuses to sync or check a yarn-only project, naming the package manager and the fix, and writes nothing', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const root = yield* temporaryDirectory({
        'harness.config.json': JSON_GUARD_CONFIG,
        'package.json': {
          name: 'fixture',
          packageManager: 'yarn@4.5.0',
        },
      });

      const sync = yield* Effect.flip(harnessKitIn(root, ['settings', 'sync']));
      const check = yield* Effect.flip(harnessKitIn(root, ['settings', 'check']));

      const lines = yield* TestConsole.errorLines;
      const written = yield* fileSystem.exists(path.join(root, '.claude', 'settings.json'));
      assert.deepStrictEqual([sync._tag, check._tag, lines.length, written], ['SettingsConfigBroken', 'SettingsConfigBroken', 2, false]);
      assert.include(String(lines), `The \`packageManager\` field of ${root}/package.json names the package manager yarn, which harness-kit does not run under.\nFix: Use npm, pnpm or bun`);
    });
  });

  it.effect('takes the configuration’s packageManager over conflicting lockfiles', () => {
    return Effect.gen(function* () {
      const root = yield* managerCheckout('npm', {
        'harness.config.json': {
          ...JSON_GUARD_CONFIG,
          packageManager: 'pnpm',
        },
        'pnpm-lock.yaml': PNPM_LOCK,
      });

      yield* harnessKitIn(root, ['settings', 'sync']);

      const printed = yield* TestConsole.logLines;
      assert.include(String(printed), 'run `pnpm install --frozen-lockfile` there');
    });
  });
});
