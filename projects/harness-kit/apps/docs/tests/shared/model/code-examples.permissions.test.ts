import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { git } from '@microeinhundert/git/testing';
import { Array, Effect, FileSystem, Path, pipe, Predicate, Schema, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { harnessKitDist } from '#src/shared/lib/harness-kit-sources.ts';
import { GUIDES_FOLDER } from '#tests/helpers/docs-files.ts';
import { CASE_TIMEOUT } from '#tests/helpers/repository-messages.ts';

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
 * An example configuration the pages show with permissions, the page that embeds
 * it, the rules `settings sync` must write for it, and whether it writes a sandbox.
 */
interface PermissionExample {
  readonly ask: readonly string[];
  readonly config: string;
  readonly deny: readonly string[];
  readonly page: string;
  readonly sandbox: boolean;
}

/**
 * The examples the pages show with `permissions`, each with rules that stand for its presets and its own entries.
 */
const PERMISSION_EXAMPLES: readonly PermissionExample[] = [
  {
    ask: ['Bash(git push *)'],
    config: 'policies/permissions.config.ts',
    deny: ['Edit(/package-lock.json)', 'Edit(/secrets/**)', 'Read(/.env)'],
    page: 'policies/permissions.mdx',
    sandbox: true,
  },
  {
    ask: ['Bash(git push origin main*)', 'Bash(git push origin release/*)'],
    config: 'recipes/force-push.config.ts',
    deny: ['Bash(git reset --hard*)'],
    page: 'recipes/stop-force-pushes.mdx',
    sandbox: false,
  },
  {
    ask: [],
    config: 'recipes/secrets.config.ts',
    deny: ['Edit(/secrets/**)', 'Edit(/.env)', 'Read(/secrets/**)', 'Read(/.env.*)'],
    page: 'recipes/protect-secrets.mdx',
    sandbox: false,
  },
  {
    ask: [],
    config: 'recipes/complete-setup.config.ts',
    deny: ['Edit(/package-lock.json)', 'Edit(/secrets/**)'],
    page: 'recipes/complete-setup.mdx',
    sandbox: true,
  },
];

/**
 * The page that quotes what `settings sync` and `settings check` print.
 */
const PERMISSIONS_PAGE = 'policies/permissions.mdx';

/**
 * A configuration of the project's own folder that writes one rule and the sandbox, named as the page names it, so the
 * paths the commands print are the page's once the folder is taken out of them.
 */
const DRIFT_CONFIG = "export default { permissions: { deny: ['Read(/.env)'] }, policies: [], sandbox: { enabled: true } };\n";

/**
 * Runs a program in a folder and returns its exit code and what it wrote.
 */
const runIn = (folder: string, command: string, args: readonly string[]) => {
  return runProcess(
    ChildProcess.make(command, args, {
      cwd: folder,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );
};

/**
 * The lines of the page's code block with the given title, without its fences.
 */
const blockLines = (pageText: string, title: string): readonly string[] => {
  return pipe(
    pageText,
    String.split('\n'),
    Array.dropWhile((line) => {
      return !pipe(line, String.includes(`title="${title}"`));
    }),
    Array.drop(1),
    Array.takeWhile((line) => {
      return !pipe(line, String.startsWith('```'));
    }),
  );
};

/**
 * The quoted lines a command's output does not hold, with the project's folder taken out of the paths it prints.
 */
const unprintedLines = (quoted: readonly string[], printed: string, folder: string): readonly string[] => {
  const relative = pipe(printed, String.replaceAll(`${folder}/`, ''));

  return Array.filter(quoted, (line) => {
    return !pipe(relative, String.includes(line));
  });
};

layer(NodeServices.layer)('What the pages say `settings sync` writes', (it) => {
  it.effect(
    'is what `settings sync` writes into the settings of a fresh repository, from the configuration the page shows',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const dist = yield* harnessKitDist;

        const problems = yield* Effect.forEach(
          PERMISSION_EXAMPLES,
          Effect.fnUntraced(function* (example: PermissionExample) {
            const pageText = yield* fileSystem.readFileString(path.join(GUIDES_FOLDER, example.page));
            const embedded = pipe(pageText, String.includes(`examples/${example.config}</include>`));
            const folder = yield* fileSystem.makeTempDirectoryScoped();
            yield* git(folder, ['init', '--quiet']);
            const sync = yield* runIn(folder, 'node', [path.join(dist, 'cli.mjs'), 'settings', 'sync', '--config', path.resolve('examples', example.config)]);

            const embedding = Array.filter([`${example.page} does not embed ${example.config}`], () => {
              return !embedded;
            });

            if (sync.exitCode !== 0) {
              return [...embedding, `${example.config}: settings sync exits ${sync.exitCode}: ${sync.stderr}`];
            }

            const text = yield* fileSystem.readFileString(path.join(folder, '.claude', 'settings.json'));
            const settings = yield* decodeSettings(text);
            const missing = [...Array.difference(example.ask, settings.permissions.ask), ...Array.difference(example.deny, settings.permissions.deny)];

            return [
              ...embedding,
              ...Array.map(missing, (rule) => {
                return `${example.config}: the settings lack ${rule}`;
              }),
              ...Array.filter([`${example.config}: the sandbox is ${Predicate.isUndefined(settings.sandbox) ? 'missing' : 'written'}`], () => {
                return Predicate.isNotUndefined(settings.sandbox) !== example.sandbox;
              }),
            ];
          }),
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(Array.flatten(problems), []);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'is quoted as `settings sync` and `settings check` print it: the rules the kit adds, the drift they find and the rules a sync drops',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const dist = yield* harnessKitDist;
        const cli = path.join(dist, 'cli.mjs');
        const pageText = yield* fileSystem.readFileString(path.join(GUIDES_FOLDER, PERMISSIONS_PAGE));
        // The commands print real paths, and the temporary folder of macOS is behind a symbolic link.
        const folder = yield* Effect.flatMap(fileSystem.makeTempDirectoryScoped(), fileSystem.realPath);
        const settingsFile = path.join(folder, '.claude', 'settings.json');
        yield* git(folder, ['init', '--quiet']);
        yield* fileSystem.writeFileString(path.join(folder, 'harness.config.ts'), DRIFT_CONFIG);

        const firstSync = yield* runIn(folder, 'node', [cli, 'settings', 'sync']);
        const writtenText = yield* fileSystem.readFileString(settingsFile);
        const written = yield* decodeSettings(writtenText);
        const kitRules = blockLines(pageText, 'Rules the kit adds to deny');

        // Someone drops the configuration's rule, adds one by hand and turns the sandbox off.
        const edited = pipe(writtenText, String.replaceAll('"Read(/.env)"', '"Bash(curl *)"'), String.replaceAll('"enabled": true', '"enabled": false'));
        yield* fileSystem.writeFileString(settingsFile, edited);
        const check = yield* runIn(folder, 'node', [cli, 'settings', 'check']);
        const sync = yield* runIn(folder, 'node', [cli, 'settings', 'sync']);

        const syncQuote = Array.filter(blockLines(pageText, 'settings sync, after someone added a rule by hand'), (line) => {
          return !pipe(line, String.startsWith('$ '));
        });

        assert.strictEqual(firstSync.exitCode, 0, firstSync.stderr);
        assert.deepStrictEqual(Array.take(written.permissions.deny, kitRules.length), kitRules);
        assert.strictEqual(check.exitCode, 2);
        assert.deepStrictEqual(unprintedLines(blockLines(pageText, 'What settings check reads'), String.concat(check.stdout, check.stderr), folder), []);
        assert.strictEqual(sync.exitCode, 0, sync.stderr);
        assert.isAbove(syncQuote.length, 2);
        assert.deepStrictEqual(unprintedLines(syncQuote, sync.stdout, folder), []);
      });
    },
    CASE_TIMEOUT,
  );
});
