import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { git, hermeticGit } from '@microeinhundert/git/testing';
import { inRealTime } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Path, pipe, Predicate, Schema, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { harnessKitDist } from '#src/shared/lib/harness-kit-sources.ts';
import { GUIDES_FOLDER } from '#tests/helpers/docs-files.ts';
import { examplePath } from '#tests/helpers/example-files.ts';
import { SESSION_TIMEOUT, STEP_LIMIT } from '#tests/helpers/example-session.ts';

/**
 * The part of `.claude/settings.json` the pages' permission examples write: the rules by list and the sandbox.
 */
const WrittenSettingsSchema = Schema.Struct({
  permissions: Schema.Struct({
    ask: Schema.Array(Schema.String).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
    deny: Schema.Array(Schema.String).pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  }),
  sandbox: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
});

/**
 * Decodes the text of a settings file.
 */
const decodeSettings = Schema.decodeEffect(Schema.fromJsonString(WrittenSettingsSchema));

/**
 * An example configuration with permissions, rules that `settings sync` must
 * write for it, and whether it writes a sandbox.
 */
interface PermissionExample {
  readonly ask: readonly string[];
  readonly config: string;
  readonly deny: readonly string[];
  readonly hasSandbox: boolean;
}

/**
 * The examples the pages show with `permissions`, each with rules that stand for its presets and its own entries.
 */
const PERMISSION_EXAMPLES: readonly PermissionExample[] = [
  {
    ask: ['Bash(git push origin main*)', 'Bash(git push origin release/*)'],
    config: 'policies/permissions/git.config.ts',
    deny: ['Bash(git push --force*)', 'Bash(git reset --hard*)', 'Bash(git commit * --no-verify*)', 'Edit(/package-lock.json)'],
    hasSandbox: false,
  },
  {
    ask: [],
    config: 'policies/permissions/cluster.config.ts',
    deny: ['Bash(kubectl delete*)', 'Bash(helm upgrade*)'],
    hasSandbox: false,
  },
  {
    ask: [],
    config: 'policies/permissions/secrets.config.ts',
    deny: ['Edit(/secrets/**)', 'Edit(/.env)', 'Read(/secrets/**)', 'Read(/.env.*)'],
    hasSandbox: false,
  },
  {
    ask: [],
    config: 'policies/permissions/sandbox.config.ts',
    deny: ['Edit(/secrets/**)'],
    hasSandbox: true,
  },
];

/**
 * The block of the page on permissions that lists the rules the kit adds.
 */
const KIT_RULES = /^```text title="Rules harness-kit adds to deny"\n(?<rules>[\s\S]*?)\n```$/mu;

/**
 * What `settings sync` writes into the settings of a fresh repository for an example configuration.
 */
const syncedSettings = Effect.fn('syncedSettings')(function* (config: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dist = yield* harnessKitDist;
  const folder = yield* fileSystem.makeTempDirectoryScoped();
  const example = yield* examplePath(config);

  yield* git(folder, ['init', '--quiet']);

  const sync = yield* runProcess(
    ChildProcess.make('node', [path.join(dist, 'cli.mjs'), 'settings', 'sync', '--config', example], {
      cwd: folder,
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  ).pipe(hermeticGit, inRealTime('harness-kit settings sync', STEP_LIMIT));

  assert.strictEqual(sync.exitCode, 0, sync.stderr);

  const text = yield* fileSystem.readFileString(path.join(folder, '.claude', 'settings.json'));

  return yield* decodeSettings(text);
});

layer(NodeServices.layer)('What `settings sync` writes for the examples with permissions', (it) => {
  it.effect.each(PERMISSION_EXAMPLES)(
    '$config',
    (example) => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const page = yield* fileSystem.readFileString(path.join(GUIDES_FOLDER, 'policies/permissions.mdx'));
        const { permissions, sandbox } = yield* syncedSettings(example.config);
        const kitRules = String.split(KIT_RULES.exec(page)?.groups?.rules ?? '', '\n');

        assert.include(page, `examples/${example.config}</include>`);
        assert.deepStrictEqual(Array.difference(example.ask, permissions.ask), []);
        assert.deepStrictEqual(Array.difference(example.deny, permissions.deny), []);
        // But for the rule of the configuration itself, whose path differs outside the repository.
        assert.deepStrictEqual(
          Array.filter(kitRules, (rule) => {
            return !pipe(rule, String.includes('harness.config')) && !Array.contains(permissions.deny, rule);
          }),
          [],
        );
        assert.isAbove(kitRules.length, 1);
        assert.strictEqual(Predicate.isNotUndefined(sandbox), example.hasSandbox);
      });
    },
    SESSION_TIMEOUT,
  );
});
