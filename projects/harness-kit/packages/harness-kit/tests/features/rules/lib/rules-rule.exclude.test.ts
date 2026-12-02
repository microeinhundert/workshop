import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path, type Schema } from 'effect';

import { gitRepository, rulesStart } from '#tests/helpers/rules-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The options that copy the one always-on rule of the harness at the given folder, keeping the target out of git as
 * the given mode says.
 */
const optionsFor = (harness: string, ignore: string = 'info-exclude'): Schema.Json => {
  return {
    ignore,
    sources: [
      {
        from: `${harness}/rules`,
        scope: 'always',
      },
    ],
  };
};

/**
 * A harness with one always-on rule.
 */
const harnessFolder = temporaryDirectory({
  'rules/writing.md': '# Writing\n',
});

/**
 * The text of the repository's exclude file.
 */
const excludeFile = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(root, '.git', 'info', 'exclude'));
});

layer(SESSION_STATE_LAYER)('RULES_CONSTRUCTOR ignore handling', (it) => {
  it.effect('a working copy that does not ignore the target gets it in its exclude file, silently, and it never shows as untracked', () => {
    return Effect.gen(function* () {
      const harness = yield* harnessFolder;
      const root = yield* gitRepository();

      const context = yield* rulesStart(optionsFor(harness), {
        cwd: root,
      });

      const untracked = yield* git(root, ['status', '--porcelain', '--untracked-files=all']);

      const excluded = yield* excludeFile(root);

      assert.strictEqual(context, '');
      assert.include(excluded, '/.claude/rules/harness/\n');
      assert.strictEqual(untracked, '');
    });
  });

  it.effect('a second start keeps an excluded target silent and adds no second line', () => {
    return Effect.gen(function* () {
      const harness = yield* harnessFolder;
      const root = yield* gitRepository();

      yield* rulesStart(optionsFor(harness), {
        cwd: root,
      });
      const before = yield* excludeFile(root);

      const context = yield* rulesStart(optionsFor(harness), {
        cwd: root,
      });

      const excluded = yield* excludeFile(root);

      assert.strictEqual(context, '');
      assert.strictEqual(excluded, before);
    });
  });

  it.effect('an exclude file with no final newline keeps its last pattern whole', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const harness = yield* harnessFolder;
      const root = yield* gitRepository();
      yield* fileSystem.writeFileString(path.join(root, '.git', 'info', 'exclude'), '*.log');

      yield* rulesStart(optionsFor(harness), {
        cwd: root,
      });

      const excluded = yield* excludeFile(root);

      assert.strictEqual(excluded, '*.log\n/.claude/rules/harness/\n');
    });
  });

  it.effect('an exclude file that cannot be written still warns', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const harness = yield* harnessFolder;
      const root = yield* gitRepository();
      const info = path.join(root, '.git', 'info');
      yield* fileSystem.remove(info, {
        recursive: true,
      });
      yield* fileSystem.writeFileString(info, 'not a folder\n');

      const context = yield* rulesStart(optionsFor(harness), {
        cwd: root,
      });

      assert.strictEqual(context, `git does not ignore .claude/rules/harness in ${root}, so the rules written there show up as untracked files: add \`/.claude/rules/harness/\` to the repository's .gitignore.`);
    });
  });

  it.effect('an ignore on the parent .claude folder counts, and nothing is added', () => {
    return Effect.gen(function* () {
      const harness = yield* harnessFolder;

      const root = yield* gitRepository({
        '.gitignore': '.claude/\n',
      });

      const context = yield* rulesStart(optionsFor(harness), {
        cwd: root,
      });

      const excluded = yield* excludeFile(root);

      assert.strictEqual(context, '');
      assert.notInclude(excluded, '.claude/rules/harness');
    });
  });

  it.effect('a session in a subfolder excludes its own target from the repository root', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const harness = yield* harnessFolder;

      const root = yield* gitRepository({
        'apps/web/package.json': '{}',
      });

      const web = path.join(root, 'apps', 'web');

      const context = yield* rulesStart(optionsFor(harness), {
        cwd: web,
        env: {
          CLAUDE_PROJECT_DIR: web,
        },
      });

      const untracked = yield* git(root, ['status', '--porcelain', '--untracked-files=all']);

      const excluded = yield* excludeFile(root);

      assert.strictEqual(context, '');
      assert.include(excluded, '/apps/web/.claude/rules/harness/\n');
      assert.strictEqual(untracked, '?? apps/web/package.json');
    });
  });

  it.effect('with warn it only warns, and with none it says nothing', () => {
    return Effect.gen(function* () {
      const harness = yield* harnessFolder;
      const warned = yield* gitRepository();
      const quiet = yield* gitRepository();

      const warning = yield* rulesStart(optionsFor(harness, 'warn'), {
        cwd: warned,
      });

      const nothing = yield* rulesStart(optionsFor(harness, 'none'), {
        cwd: quiet,
      });

      const excluded = yield* excludeFile(warned);

      assert.include(warning, 'git does not ignore .claude/rules/harness');
      assert.notInclude(excluded, '.claude/rules/harness');
      assert.strictEqual(nothing, '');
    });
  });
});
