import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Option, Path, String } from 'effect';

import { PLATFORMS } from '#src/app/platforms.ts';
import { type StageOptions, stagePlugin } from '#src/features/plugin/lib/plugin-staging.ts';
import { failingWrite } from '#tests/helpers/failing-write.ts';
import { claudePluginFixture, mcpPluginFixture, pluginFixture } from '#tests/helpers/plugin-fixture.ts';

/**
 * Files a plugin folder holds that no release carries: workspace tooling and file metadata.
 */
const NOISE = {
  '._plugin.json': 'apple double',
  '.DS_Store': 'finder',
  '.turbo/cache.json': '{}',
  'node_modules/dependency/index.js': 'module.exports = {};',
  'package.json': '{}',
  'skills/__MACOSX/example/SKILL.md': 'archived',
  'skills/example/.DS_Store': 'finder',
  'skills/example/references/._work.md': 'apple double',
  'turbo.json': '{}',
};

/**
 * Files file metadata and installed dependencies are, which no platform packages.
 */
const CLAUDE_NOISE = {
  '._plugin.json': 'apple double',
  '.DS_Store': 'finder',
  'node_modules/dependency/index.js': 'module.exports = {};',
  'skills/example/.DS_Store': 'finder',
  'skills/example/references/._work.md': 'apple double',
};

/**
 * The files below a folder, relative to it and sorted.
 */
const filesBelow = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const entries = yield* fileSystem.readDirectory(root, {
    recursive: true,
  });

  const files = yield* Effect.filter(entries, (entry) => {
    return Effect.map(fileSystem.stat(path.join(root, entry)), (information) => {
      return information.type === 'File';
    });
  });

  return Array.sort(files, String.Order);
});

/**
 * What a staged example plugin holds.
 */
const STAGED = ['.app.json', '.codex-plugin/plugin.json', 'plugin.json', 'skills/example/SKILL.md', 'skills/example/references/work.md'];

/**
 * Stages a plugin whose platform its manifest marks.
 */
const CHATGPT: StageOptions = {
  platform: Option.none(),
  platforms: PLATFORMS,
};

layer(NodeServices.layer, {
  buildPerTest: true,
})('Plugin staging', (it) => {
  it.effect('copies the manifests and the skills and leaves out workspace tooling and file metadata', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture(NOISE);
      const parent = yield* temporaryDirectory({});
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');
      const staged = yield* stagePlugin(root, out, CHATGPT);

      const copied = yield* filesBelow(out);

      assert.deepStrictEqual(Array.sort(staged, String.Order), STAGED);
      assert.deepStrictEqual(copied, STAGED);
    });
  });

  it.effect('copies the MCP servers of a portable plugin and only the manifests it holds', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture(NOISE);
      const parent = yield* temporaryDirectory({});
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');
      const staged = yield* stagePlugin(root, out, CHATGPT);
      const copied = yield* filesBelow(out);
      const expected = ['mcp.json', 'plugin.json', 'skills/example/SKILL.md', 'skills/example/references/work.md'];

      assert.deepStrictEqual(Array.sort(staged, String.Order), expected);
      assert.deepStrictEqual(copied, expected);
    });
  });

  it.effect('copies the bytes of every file', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const parent = yield* temporaryDirectory({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      yield* stagePlugin(root, path.join(parent, 'stage'), CHATGPT);

      const staged = yield* fileSystem.readFile(path.join(parent, 'stage', 'skills/example/SKILL.md'));
      const original = yield* fileSystem.readFile(path.join(root, 'skills/example/SKILL.md'));

      assert.deepStrictEqual(staged, original);
    });
  });

  it.effect('stages into an existing empty directory', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const out = yield* temporaryDirectory({});
      const staged = yield* stagePlugin(root, out, CHATGPT);

      assert.sameMembers([...staged], STAGED);
    });
  });

  it.effect('refuses a directory that already holds files, since a stale file would ship', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();

      const out = yield* temporaryDirectory({
        'old.json': '{}',
      });

      const failure = yield* Effect.flip(stagePlugin(root, out, CHATGPT));

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'must be empty');

      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const kept = yield* fileSystem.exists(path.join(out, 'old.json'));

      assert.isTrue(kept);
    });
  });

  it.effect('refuses a directory inside the plugin', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const path = yield* Path.Path;
      const failure = yield* Effect.flip(stagePlugin(root, path.join(root, 'stage'), CHATGPT));

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'outside the plugin');
    });
  });

  it.effect('fails with a diagnostic when a manifest is missing', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        'skills/example/SKILL.md': '# Router',
      });

      const parent = yield* temporaryDirectory({});
      const path = yield* Path.Path;
      const failure = yield* Effect.flip(stagePlugin(root, path.join(parent, 'stage'), CHATGPT));

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'Could not stage plugin: the folder holds no plugin manifest');
      assert.include(failure.message, 'plugin.json or .codex-plugin/plugin.json (ChatGPT)');
      assert.include(failure.message, '.claude-plugin/plugin.json (Claude Code)');
    });
  });

  it.effect('removes what it copied when a write fails, so the next run finds the folder fresh', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const parent = yield* temporaryDirectory({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');

      const failure = yield* stagePlugin(root, out, CHATGPT).pipe(Effect.provideService(FileSystem.FileSystem, failingWrite(fileSystem, path.join(out, 'skills/example/SKILL.md'))), Effect.flip);

      const left = yield* fileSystem.exists(out);

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'Could not stage plugin');
      assert.isFalse(left);

      const staged = yield* stagePlugin(root, out, CHATGPT);

      assert.sameMembers([...staged], STAGED);
    });
  });

  it.effect('copies the second MCP manifest and the assets a plugin declares', () => {
    return Effect.gen(function* () {
      const root = yield* mcpPluginFixture({
        '.mcp.json': {
          mcpServers: {},
        },
        'assets/logo.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"/>',
      });

      const parent = yield* temporaryDirectory({});
      const path = yield* Path.Path;
      const staged = yield* stagePlugin(root, path.join(parent, 'stage'), CHATGPT);

      assert.deepStrictEqual(staged, ['.mcp.json', 'assets/logo.svg', 'mcp.json', 'plugin.json', 'skills/example/SKILL.md', 'skills/example/references/work.md']);
    });
  });

  it.effect('removes an existing empty staging directory when a write fails', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture();
      const out = yield* temporaryDirectory({});
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const failure = yield* stagePlugin(root, out, CHATGPT).pipe(Effect.provideService(FileSystem.FileSystem, failingWrite(fileSystem, path.join(out, 'plugin.json'))), Effect.flip);

      const left = yield* fileSystem.exists(out);

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.isFalse(left);
    });
  });

  it.effect('stages the whole folder of a Claude Code plugin, minus tooling and file metadata', () => {
    return Effect.gen(function* () {
      const root = yield* claudePluginFixture({
        ...CLAUDE_NOISE,
        'docs/guide.md': 'Guide',
        'README.md': 'Readme',
      });

      const parent = yield* temporaryDirectory({});
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');
      const staged = yield* stagePlugin(root, out, CHATGPT);
      const copied = yield* filesBelow(out);

      const expected = ['.claude-plugin/plugin.json', '.mcp.json', 'README.md', 'commands/hello.md', 'docs/guide.md', 'skills/example/SKILL.md', 'skills/example/references/work.md'];

      assert.deepStrictEqual(Array.sort(staged, String.Order), expected);
      assert.deepStrictEqual(copied, expected);
    });
  });

  it.effect('stages a ChatGPT folder as Claude Code when the platform is named, copying what ChatGPT leaves behind', () => {
    return Effect.gen(function* () {
      const root = yield* pluginFixture({
        'README.md': 'Readme',
      });

      const parent = yield* temporaryDirectory({});
      const path = yield* Path.Path;

      const staged = yield* stagePlugin(root, path.join(parent, 'stage'), {
        ...CHATGPT,
        platform: Option.some('claude'),
      });

      assert.include(staged, 'README.md');
    });
  });

  it.effect('refuses a folder that holds the manifests of both platforms unless the platform is named', () => {
    return Effect.gen(function* () {
      const root = yield* claudePluginFixture({
        'plugin.json': {},
      });

      const parent = yield* temporaryDirectory({});
      const path = yield* Path.Path;
      const out = path.join(parent, 'stage');
      const failure = yield* Effect.flip(stagePlugin(root, out, CHATGPT));

      assert.strictEqual(failure._tag, 'ValidationFailed');
      assert.include(failure.message, 'more than one platform');

      const staged = yield* stagePlugin(root, out, {
        ...CHATGPT,
        platform: Option.some('claude'),
      });

      assert.include(staged, '.claude-plugin/plugin.json');
    });
  });
});
