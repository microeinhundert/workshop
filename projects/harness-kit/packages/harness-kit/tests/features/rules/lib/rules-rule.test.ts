import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Option, Path, type Schema } from 'effect';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { RULES_CONSTRUCTOR } from '#src/features/rules/lib/rules-constructor.ts';
import { fileTextsBelow, gitRepository, rulesStart } from '#tests/helpers/rules-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The rules of a harness: two always-on rules.
 */
const HARNESS_RULES = {
  'rules/review.md': '# Review\n\nRead the diff twice.\n',
  'rules/writing.md': '# Writing\n\nShort sentences.\n',
};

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

layer(SESSION_STATE_LAYER)('RULES_CONSTRUCTOR', (it) => {
  it.effect('is a built-in constructor named rules that fails open on session starts', () => {
    return Effect.gen(function* () {
      const found = Array.findFirst(BUILT_IN_CONSTRUCTORS, (constructor) => {
        return constructor.name === 'rules';
      });

      const rule = yield* Effect.fromResult(
        RULES_CONSTRUCTOR.requireRule({
          sources: [],
        }),
      );

      assert.deepStrictEqual(
        Option.map(found, (constructor) => {
          return constructor.failMode;
        }),
        Option.some('open'),
      );
      assert.deepStrictEqual(rule.events, []);
      assert.isTrue(rule.onSettingsSync);
    });
  });

  it.effect('a working copy receives every always-on rule, byte-identical, and the sync names them', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const harness = yield* temporaryDirectory(HARNESS_RULES);

      const cwd = yield* gitRepository({
        '.gitignore': '.claude/rules/\n',
      });

      const context = yield* rulesStart(alwaysFrom(harness), {
        cwd,
      });

      const written = yield* fileTextsBelow(path.join(cwd, '.claude', 'rules', 'harness'));
      const copy = yield* fileSystem.readFile(path.join(cwd, '.claude', 'rules', 'harness', 'writing.md'));
      const original = yield* fileSystem.readFile(path.join(harness, 'rules', 'writing.md'));

      assert.strictEqual(context, 'Wrote the new or changed rules review.md, writing.md into .claude/rules/harness.');
      assert.deepStrictEqual(written, ['review.md: # Review\n\nRead the diff twice.', 'writing.md: # Writing\n\nShort sentences.']);
      assert.deepStrictEqual(copy, original);
    });
  });

  it.effect('a hand edit is overwritten, a dropped rule is gone, and files beside the target stay', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const harness = yield* temporaryDirectory(HARNESS_RULES);

      const cwd = yield* gitRepository({
        '.claude/rules/other/jira.md': 'another target\n',
        '.claude/rules/stray.md': 'a flat rule of another writer\n',
        '.gitignore': '.claude/rules/\n',
      });

      const options = alwaysFrom(harness);

      yield* rulesStart(options, {
        cwd,
      });
      yield* writeFiles(cwd, {
        '.claude/rules/harness/writing.md': 'edited by hand\n',
      });
      yield* fileSystem.remove(path.join(harness, 'rules', 'review.md'));

      const context = yield* rulesStart(options, {
        cwd,
      });

      const written = yield* fileTextsBelow(path.join(cwd, '.claude', 'rules'));

      assert.strictEqual(context, 'Wrote the new or changed rules writing.md into .claude/rules/harness.\n\nRemoved the rules review.md from .claude/rules/harness, which are no longer in their sources.');
      assert.deepStrictEqual(written, ['harness/writing.md: # Writing\n\nShort sentences.', 'other/jira.md: another target', 'stray.md: a flat rule of another writer']);
    });
  });

  it.effect('writes the rules into the folder the sync runs in and nothing at the repository root', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const harness = yield* temporaryDirectory(HARNESS_RULES);

      const root = yield* gitRepository({
        '.gitignore': '.claude/\n',
        'apps/web/package.json': '{}',
      });

      const web = path.join(root, 'apps', 'web');

      yield* rulesStart(alwaysFrom(harness), {
        cwd: web,
      });
      const inSession = yield* fileTextsBelow(path.join(web, '.claude', 'rules', 'harness'));
      const atRoot = yield* fileTextsBelow(path.join(root, '.claude'));

      assert.lengthOf(inSession, 2);
      assert.deepStrictEqual(atRoot, []);
    });
  });

  it.effect('names a missing rules folder, and finds a relative one beside the configuration that names it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const plugin = yield* temporaryDirectory({
        ...HARNESS_RULES,
        'harness.config.json': '{}',
      });

      const cwd = yield* temporaryDirectory();

      const options: Schema.Json = {
        sources: [
          {
            from: 'rules',
            scope: 'always',
          },
        ],
      };

      const missing = yield* rulesStart(options, {
        cwd,
      });

      const found = yield* rulesStart(options, {
        cwd,
        entry: {
          configFolder: plugin,
        },
      });

      const written = yield* fileTextsBelow(path.join(cwd, '.claude', 'rules', 'harness'));

      assert.strictEqual(missing, `The rules folder ${path.join(cwd, 'rules')} does not exist, so its rules were not written.`);
      assert.include(found, 'Wrote the new or changed rules ');
      assert.lengthOf(written, 2);
    });
  });
});
