import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, type Schema } from 'effect';

import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { DryRun } from '#src/shared/lib/dry-run.ts';
import { fileTextsBelow, gitRepository, optionsFor, rulesStart } from '#tests/helpers/rules-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The rule files below the default target.
 */
const written = Effect.fnUntraced(function* (cwd: string) {
  const path = yield* Path.Path;

  return yield* fileTextsBelow(path.join(cwd, '.claude', 'rules', 'harness'));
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

layer(SESSION_STATE_LAYER)('rules with several owners, and what a sync reports', (it) => {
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

  it.effect('names the new or changed rules it wrote, and nothing for rules already in place', () => {
    return Effect.gen(function* () {
      const harness = yield* temporaryDirectory({
        'rules/a.md': '# A\n\nfirst text\n',
      });

      const cwd = yield* gitRepository({
        '.gitignore': '.claude/rules/\n',
      });

      const first = yield* rulesStart(optionsFor(harness), {
        cwd,
      });

      const unchanged = yield* rulesStart(optionsFor(harness), {
        cwd,
      });

      yield* writeFiles(harness, {
        'rules/b.md': 'second text\n',
      });

      const added = yield* rulesStart(optionsFor(harness), {
        cwd,
      });

      assert.strictEqual(first, 'Wrote the new or changed rules a.md into .claude/rules/harness.');
      assert.strictEqual(unchanged, '');
      assert.strictEqual(added, 'Wrote the new or changed rules b.md into .claude/rules/harness.');
    });
  });

  it.effect('under a dry run it names the changed rules as out of date and writes nothing', () => {
    return Effect.gen(function* () {
      const harness = yield* temporaryDirectory({
        'rules/a.md': 'old text\n',
        'rules/b.md': 'steady\n',
      });

      const cwd = yield* gitRepository({
        '.gitignore': '.claude/rules/\n',
      });

      yield* rulesStart(optionsFor(harness), {
        cwd,
      });
      yield* writeFiles(harness, {
        'rules/a.md': 'new text\n',
      });

      const context = yield* rulesStart(optionsFor(harness), {
        cwd,
      }).pipe(Effect.provideService(DryRun, true));

      const kept = yield* written(cwd);

      assert.strictEqual(context, '.claude/rules/harness is out of date: the rules a.md are new or changed.');
      assert.deepStrictEqual(kept, ['a.md: old text', 'b.md: steady']);
    });
  });

  it.effect('names a rule gone from its source: as out of date under a dry run, as removed by a sync', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const harness = yield* temporaryDirectory({
        'rules/a.md': 'kept\n',
        'rules/b.md': 'dropped\n',
      });

      const cwd = yield* gitRepository({
        '.gitignore': '.claude/rules/\n',
      });

      yield* rulesStart(optionsFor(harness), {
        cwd,
      });
      yield* fileSystem.remove(path.join(harness, 'rules', 'b.md'));

      const dryRun = yield* rulesStart(optionsFor(harness), {
        cwd,
      }).pipe(Effect.provideService(DryRun, true));

      const synced = yield* rulesStart(optionsFor(harness), {
        cwd,
      });

      assert.strictEqual(dryRun, '.claude/rules/harness is out of date: the rules b.md are no longer in their sources.');
      assert.strictEqual(synced, 'Removed the rules b.md from .claude/rules/harness, which are no longer in their sources.');
    });
  });
});
