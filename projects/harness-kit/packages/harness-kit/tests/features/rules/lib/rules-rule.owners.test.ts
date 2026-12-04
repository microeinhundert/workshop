import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Path, type Schema, String } from 'effect';

import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { filesBelow, gitRepository, rulesStart } from '#tests/helpers/rules-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The options that copy the rules of the given harness folder into the default target.
 */
const optionsFor = (harness: string): Schema.Json => {
  return {
    sources: [
      {
        from: `${harness}/rules`,
        scope: 'always',
      },
    ],
  };
};

/**
 * The options that copy the rules of the given harness folder and announce the new or changed ones within a budget.
 */
const announcing = (harness: string, budget: number): Schema.Json => {
  return {
    announceBudget: budget,
    announceChanged: true,
    sources: [
      {
        from: `${harness}/rules`,
        scope: 'always',
      },
    ],
  };
};

/**
 * The rule files below the default target.
 */
const written = Effect.fnUntraced(function* (cwd: string) {
  const path = yield* Path.Path;

  return yield* filesBelow(path.join(cwd, '.claude', 'rules', 'harness'));
});

/**
 * The entry of the first of two owners of one folder.
 */
const FIRST = {
  id: PolicyIdSchema.make('first'),
};

/**
 * The entry of the second owner.
 */
const SECOND = {
  id: PolicyIdSchema.make('second'),
};

layer(SESSION_STATE_LAYER)('rules with several owners and announcements', (it) => {
  it.effect('two rules entries in one folder keep each other files, and a dropped rule goes only from its owner', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const first = yield* temporaryDirectory({
        'rules/a.md': 'from first\n',
        'rules/b.md': 'also from first\n',
      });

      const second = yield* temporaryDirectory({
        'rules/c.md': 'from second\n',
      });

      const cwd = yield* gitRepository({
        '.gitignore': '.claude/rules/\n',
      });

      yield* rulesStart(optionsFor(first), {
        cwd,
        entry: FIRST,
      });
      yield* rulesStart(optionsFor(second), {
        cwd,
        entry: SECOND,
      });
      const both = yield* written(cwd);

      yield* fileSystem.remove(path.join(first, 'rules', 'b.md'));
      yield* rulesStart(optionsFor(first), {
        cwd,
        entry: FIRST,
      });
      yield* rulesStart(optionsFor(second), {
        cwd,
        entry: SECOND,
      });
      const afterDrop = yield* written(cwd);

      assert.deepStrictEqual(both, ['a.md: from first', 'b.md: also from first', 'c.md: from second']);
      assert.deepStrictEqual(afterDrop, ['a.md: from first', 'c.md: from second']);
    });
  });

  it.effect('a file of another writer survives once the target has a manifest, and a target without one is refilled once', () => {
    return Effect.gen(function* () {
      const harness = yield* temporaryDirectory({
        'rules/a.md': 'rule\n',
      });

      const cwd = yield* gitRepository({
        '.claude/rules/harness/old.md': 'written by an older kit\n',
        '.gitignore': '.claude/rules/\n',
      });

      yield* rulesStart(optionsFor(harness), {
        cwd,
      });
      const refilled = yield* written(cwd);

      yield* writeFiles(cwd, {
        '.claude/rules/harness/foreign.md': 'another owner\n',
      });
      yield* rulesStart(optionsFor(harness), {
        cwd,
      });
      const kept = yield* written(cwd);

      assert.deepStrictEqual(refilled, ['a.md: rule']);
      assert.deepStrictEqual(kept, ['a.md: rule', 'foreign.md: another owner']);
    });
  });

  it.effect('a rule removed from its source is removed with its empty folder, and the target goes with its last rule', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const harness = yield* temporaryDirectory({
        'rules/a.md': 'rule\n',
      });

      const cwd = yield* gitRepository({
        '.gitignore': '.claude/rules/\n',
      });

      const options: Schema.Json = {
        sources: [
          {
            from: `${harness}/rules`,
            scope: 'always',
          },
          {
            from: `${harness}/rules`,
            into: 'nested',
            scope: 'always',
          },
        ],
      };

      yield* rulesStart(options, {
        cwd,
      });
      const filled = yield* written(cwd);

      yield* fileSystem.remove(path.join(harness, 'rules', 'a.md'));
      yield* rulesStart(options, {
        cwd,
      });
      const target = yield* fileSystem.exists(path.join(cwd, '.claude', 'rules', 'harness'));

      assert.deepStrictEqual(filled, ['a.md: rule', 'nested/a.md: rule']);
      assert.isFalse(target);
    });
  });

  it.effect('announces nothing by default, and a new rule with its text when announceChanged is on, not an unchanged one', () => {
    return Effect.gen(function* () {
      const harness = yield* temporaryDirectory({
        'rules/a.md': '# A\n\nfirst text\n',
      });

      const cwd = yield* gitRepository({
        '.gitignore': '.claude/rules/\n',
      });

      const quiet = yield* rulesStart(optionsFor(harness), {
        cwd,
      });

      const loud = announcing(harness, 8192);

      const unchanged = yield* rulesStart(loud, {
        cwd,
      });

      yield* writeFiles(harness, {
        'rules/b.md': 'second text\n',
      });

      const added = yield* rulesStart(loud, {
        cwd,
      });

      const again = yield* rulesStart(loud, {
        cwd,
      });

      assert.strictEqual(quiet, '');
      assert.strictEqual(unchanged, '');
      assert.include(added, 'b.md');
      assert.include(added, 'second text');
      assert.notInclude(added, 'first text');
      assert.strictEqual(again, '');
    });
  });

  it.effect('a changed rule is announced with its new text', () => {
    return Effect.gen(function* () {
      const harness = yield* temporaryDirectory({
        'rules/a.md': 'old text\n',
        'rules/b.md': 'steady\n',
      });

      const cwd = yield* gitRepository({
        '.gitignore': '.claude/rules/\n',
      });

      const options = announcing(harness, 8192);

      yield* rulesStart(options, {
        cwd,
      });
      yield* writeFiles(harness, {
        'rules/a.md': 'new text\n',
      });

      const context = yield* rulesStart(options, {
        cwd,
      });

      assert.include(context, 'new text');
      assert.notInclude(context, 'old text');
      assert.notInclude(context, 'steady');
    });
  });

  it.effect('past announceBudget bytes it lists the file names it left out', () => {
    return Effect.gen(function* () {
      const harness = yield* temporaryDirectory({
        'rules/a.md': 'short\n',
        'rules/b.md': `${String.repeat('long ', 40)}\n`,
        'rules/c.md': 'tail\n',
      });

      const cwd = yield* gitRepository({
        '.gitignore': '.claude/rules/\n',
      });

      const context = yield* rulesStart(announcing(harness, 50), {
        cwd,
      });

      assert.include(context, 'short');
      assert.notInclude(context, 'long long');
      assert.notInclude(context, 'tail');
      assert.include(context, 'b.md, c.md');
    });
  });
});
