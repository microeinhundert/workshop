import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Path, Ref } from 'effect';

import { DryRun, DryRunDrift } from '#src/shared/lib/dry-run.ts';
import { gitRepository, optionsFor, rulesStart } from '#tests/helpers/rules-world.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The exclude file of a repository whose 1.x rules entry added its target there, among lines of the repository's own.
 */
const EXCLUDED = '# git ls-files --others --exclude-from=.git/info/exclude\n/build/\n/.claude/rules/harness/\n/apps/web/.claude/rules/harness/\n*.log\n';

/**
 * The text of the repository's exclude file.
 */
const excludeFile = Effect.fnUntraced(function* (root: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  return yield* fileSystem.readFileString(path.join(root, '.git', 'info', 'exclude'));
});

/**
 * A repository whose exclude file holds {@link EXCLUDED}, and a harness folder with one rule; their folders.
 */
const upgradedRepository = Effect.gen(function* () {
  const harness = yield* temporaryDirectory({
    'rules/a.md': 'Write short sentences.\n',
  });

  const root = yield* gitRepository({
    'apps/web/package.json': '{}\n',
  });

  yield* writeFiles(root, {
    '.git/info/exclude': EXCLUDED,
  });

  return {
    harness,
    root,
  };
});

layer(SESSION_STATE_LAYER)('rules and the exclude line of 1.x', (it) => {
  it.effect("a sync removes the line 1.x added to the repository's exclude file for its target, and only that line", () => {
    return Effect.gen(function* () {
      const { harness, root } = yield* upgradedRepository;

      const context = yield* rulesStart(optionsFor(harness), {
        cwd: root,
      });

      const excluded = yield* excludeFile(root);
      const status = yield* git(root, ['status', '--porcelain', '--untracked-files=all', '.claude']);

      assert.strictEqual(excluded, '# git ls-files --others --exclude-from=.git/info/exclude\n/build/\n/apps/web/.claude/rules/harness/\n*.log\n');
      assert.include(context, 'Removed /.claude/rules/harness/ from .git/info/exclude, where harness-kit 1.x put it, so git sees the rules of .claude/rules/harness again.');
      assert.include(status, '.claude/rules/harness/a.md');
    });
  });

  it.effect('a sync in a folder of the repository removes the line of that folder', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const { harness, root } = yield* upgradedRepository;

      yield* rulesStart(optionsFor(harness), {
        cwd: path.join(root, 'apps', 'web'),
      });

      const excluded = yield* excludeFile(root);

      assert.strictEqual(excluded, '# git ls-files --others --exclude-from=.git/info/exclude\n/build/\n/.claude/rules/harness/\n*.log\n');
    });
  });

  it.effect('an exclude file it cannot read leaves the sync writing the rules and naming nothing about it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { harness, root } = yield* upgradedRepository;
      const exclude = path.join(root, '.git', 'info', 'exclude');

      yield* fileSystem.remove(exclude);
      yield* fileSystem.makeDirectory(exclude);

      const context = yield* rulesStart(optionsFor(harness), {
        cwd: root,
      });

      assert.strictEqual(context, 'Wrote the new or changed rules a.md into .claude/rules/harness.');
    });
  });

  it.effect('under a dry run it reports the line as drift and leaves the file alone', () => {
    return Effect.gen(function* () {
      const { harness, root } = yield* upgradedRepository;

      yield* rulesStart(optionsFor(harness), {
        cwd: root,
      });
      yield* writeFiles(root, {
        '.git/info/exclude': EXCLUDED,
      });

      const context = yield* rulesStart(optionsFor(harness), {
        cwd: root,
      }).pipe(Effect.provideService(DryRun, true));

      const excluded = yield* excludeFile(root);

      assert.strictEqual(context, '.git/info/exclude still holds /.claude/rules/harness/, where harness-kit 1.x put it, so git does not see the rules of .claude/rules/harness.');
      assert.strictEqual(excluded, EXCLUDED);
    });
  });

  it.effect('under settings check the line is drift the check fails on, not context', () => {
    return Effect.gen(function* () {
      const { harness, root } = yield* upgradedRepository;
      const drift = yield* Ref.make<readonly string[]>([]);

      yield* rulesStart(optionsFor(harness), {
        cwd: root,
      });
      yield* writeFiles(root, {
        '.git/info/exclude': EXCLUDED,
      });

      const context = yield* rulesStart(optionsFor(harness), {
        cwd: root,
      }).pipe(Effect.provideService(DryRun, true), Effect.provideService(DryRunDrift, drift));

      const collected = yield* Ref.get(drift);

      assert.strictEqual(context, '');
      assert.deepStrictEqual(collected, ['.git/info/exclude still holds /.claude/rules/harness/, where harness-kit 1.x put it, so git does not see the rules of .claude/rules/harness.']);
    });
  });
});
