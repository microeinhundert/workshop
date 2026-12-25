import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, type Schema } from 'effect';

import { fileTextsBelow, rulesStart } from '#tests/helpers/rules-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A harness with two always-on rules, removed with the test's scope.
 */
const harnessFolder = temporaryDirectory({
  'rules/review.md': '# Review\n',
  'rules/writing.md': '# Writing\n',
});

/**
 * The options that copy the always-on rules of the harness at the given folder.
 */
const alwaysFrom = (harness: string): Schema.Json => {
  return {
    sources: [
      {
        from: `${harness}/rules`,
        scope: 'always',
      },
    ],
  };
};

layer(SESSION_STATE_LAYER)('RULES_CONSTRUCTOR where the session runs', (it) => {
  it.effect('a rule linked into the harness is copied as the rule it names, and a linked folder is no rule', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const harness = yield* harnessFolder;

      const elsewhere = yield* temporaryDirectory({
        'notes/shared.md': '# Shared\n',
      });

      const plain = yield* temporaryDirectory();

      yield* fileSystem.symlink(path.join(elsewhere, 'notes', 'shared.md'), path.join(harness, 'rules', 'shared.md'));
      yield* fileSystem.symlink(path.join(elsewhere, 'notes'), path.join(harness, 'rules', 'notes.md'));

      yield* rulesStart(alwaysFrom(harness), {
        cwd: plain,
      });

      const written = yield* fileTextsBelow(path.join(plain, '.claude', 'rules', 'harness'));

      assert.lengthOf(written, 3);
      assert.include(written, 'shared.md: # Shared');
    });
  });

  it.effect('a folder outside git gets the rules without a warning', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const harness = yield* harnessFolder;
      const plain = yield* temporaryDirectory();

      const context = yield* rulesStart(alwaysFrom(harness), {
        cwd: plain,
      });

      const written = yield* fileTextsBelow(path.join(plain, '.claude', 'rules', 'harness'));

      assert.include(context, 'Wrote the new or changed rules ');
      assert.lengthOf(written, 2);
    });
  });

  it.effect('a session in the home folder, the config folder or below it writes no rules and says why', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const harness = yield* harnessFolder;

      const home = yield* temporaryDirectory({
        'config/projects/a/.keep': '',
      });

      const config = path.join(home, 'config');

      const env = {
        CLAUDE_CONFIG_DIR: config,
        HOME: home,
      };

      const inHome = yield* rulesStart(alwaysFrom(harness), {
        cwd: home,
        env,
      });

      const inConfig = yield* rulesStart(alwaysFrom(harness), {
        cwd: config,
        env,
      });

      const belowConfig = yield* rulesStart(alwaysFrom(harness), {
        cwd: path.join(config, 'projects', 'a'),
        env,
      });

      const written = yield* fileTextsBelow(home);

      assert.strictEqual(inHome, `${home} is the home folder, so no rules were written.`);
      assert.strictEqual(inConfig, `${config} is the Claude Code configuration folder or lies inside it, so no rules were written.`);
      assert.include(belowConfig, 'is the Claude Code configuration folder or lies inside it, so no rules were written.');
      assert.deepStrictEqual(written, ['config/projects/a/.keep: ']);
    });
  });

  it.effect('a config folder reached through a link, and ~/.claude without CLAUDE_CONFIG_DIR, count as the config folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const harness = yield* harnessFolder;

      const home = yield* temporaryDirectory({
        '.claude/.keep': '',
        'real-config/.keep': '',
      });

      yield* fileSystem.symlink(path.join(home, 'real-config'), path.join(home, 'config-link'));

      const linked = yield* rulesStart(alwaysFrom(harness), {
        cwd: path.join(home, 'config-link'),
        env: {
          CLAUDE_CONFIG_DIR: path.join(home, 'real-config'),
          HOME: home,
        },
      });

      const namedByLink = yield* rulesStart(alwaysFrom(harness), {
        cwd: path.join(home, 'real-config'),
        env: {
          CLAUDE_CONFIG_DIR: path.join(home, 'config-link'),
          HOME: home,
        },
      });

      const defaulted = yield* rulesStart(alwaysFrom(harness), {
        cwd: path.join(home, '.claude'),
        env: {
          HOME: home,
        },
      });

      assert.include(linked, 'so no rules were written.');
      assert.include(namedByLink, 'so no rules were written.');
      assert.include(defaulted, 'is the Claude Code configuration folder or lies inside it, so no rules were written.');
    });
  });

  it.effect('a working copy below the home folder still receives the rules', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const harness = yield* harnessFolder;

      const home = yield* temporaryDirectory({
        'work/project/.keep': '',
      });

      const project = path.join(home, 'work', 'project');

      const context = yield* rulesStart(alwaysFrom(harness), {
        cwd: project,
        env: {
          HOME: home,
        },
      });

      const written = yield* fileTextsBelow(path.join(project, '.claude', 'rules', 'harness'));

      assert.include(context, 'Wrote the new or changed rules ');
      assert.lengthOf(written, 2);
    });
  });

  it.effect('a project folder that does not exist gets one line and nothing is written', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const harness = yield* harnessFolder;
      const parent = yield* temporaryDirectory();
      const missing = path.join(parent, 'gone');

      const context = yield* rulesStart(alwaysFrom(harness), {
        cwd: missing,
      });

      const written = yield* fileTextsBelow(parent);

      assert.strictEqual(context, `${missing} is not a directory, so no rules were written.`);
      assert.deepStrictEqual(written, []);
    });
  });
});
