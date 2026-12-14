import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Deferred, Effect, FileSystem, Order, Path, pipe, PlatformError, Ref, type Schema, String } from 'effect';

import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { DryRun } from '#src/shared/lib/dry-run.ts';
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
 * The default target of the rules in the given folder.
 */
const targetIn = Effect.fnUntraced(function* (cwd: string) {
  const path = yield* Path.Path;

  return path.join(cwd, '.claude', 'rules', 'harness');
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

/**
 * A file system whose first listing of the given folder opens the gate and answers only once the other side is done,
 * so what waits on the gate runs whole between a caller's look at the folder and what it does with it.
 */
const overtakenAt = Effect.fnUntraced(function* (folder: string, gate: Deferred.Deferred<void>, done: Deferred.Deferred<void>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const isOvertaken = yield* Ref.make(false);

  const overtaking: FileSystem.FileSystem = {
    ...fileSystem,
    readDirectory: Effect.fnUntraced(function* (listed, options) {
      const names = yield* Effect.exit(fileSystem.readDirectory(listed, options));
      const wasOvertaken = yield* Ref.get(isOvertaken);

      if (listed === folder && !wasOvertaken) {
        yield* Ref.set(isOvertaken, true);
        yield* Deferred.succeed(gate, undefined);
        yield* Deferred.await(done);
      }

      return yield* names;
    }),
  };

  return overtaking;
});

/**
 * A file system that cannot remove an entry whose path ends with the given text, as a sync killed before it removed
 * the entry leaves it.
 */
const unremovable = (fileSystem: FileSystem.FileSystem, ending: string): FileSystem.FileSystem => {
  return {
    ...fileSystem,
    remove: (entry, options) => {
      if (pipe(entry, String.endsWith(ending))) {
        return Effect.fail(
          PlatformError.systemError({
            _tag: 'Unknown',
            method: 'remove',
            module: 'FileSystem',
          }),
        );
      }

      return fileSystem.remove(entry, options);
    },
  };
};

layer(SESSION_STATE_LAYER)('the manifests of the rules owners', (it) => {
  it.effect('two owners that fill one fresh target at once both end with their files', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const first = yield* temporaryDirectory({
        'rules/a.md': 'from first\n',
      });

      const second = yield* temporaryDirectory({
        'rules/c.md': 'from second\n',
      });

      const cwd = yield* gitRepository({
        '.gitignore': '.claude/rules/\n',
      });

      const target = yield* targetIn(cwd);
      const gate = yield* Deferred.make<void>();
      const done = yield* Deferred.make<void>();

      // The first owner's whole sync runs between the second owner's look at the target and what it does with it.
      yield* Deferred.await(gate).pipe(
        Effect.andThen(
          rulesStart(optionsFor(first), {
            cwd,
            entry: FIRST,
          }),
        ),
        Effect.ensuring(Deferred.succeed(done, undefined)),
        Effect.forkChild,
      );

      const overtaking = yield* overtakenAt(target, gate, done);

      yield* rulesStart(optionsFor(second), {
        cwd,
        entry: SECOND,
      }).pipe(Effect.provideService(FileSystem.FileSystem, overtaking));

      const both = yield* filesBelow(target);
      const names = yield* fileSystem.readDirectory(target);
      const manifests = Array.filter(names, String.startsWith('.harness-rules.'));

      assert.deepStrictEqual(both, ['a.md: from first', 'c.md: from second']);
      assert.deepStrictEqual(Array.sort(manifests, Order.String), ['.harness-rules.first.json', '.harness-rules.second.json']);
    });
  });

  it.effect('a manifest that cannot be read keeps what the target holds, and is written anew', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const harness = yield* temporaryDirectory({
        'rules/a.md': 'rule\n',
      });

      const cwd = yield* gitRepository({
        '.claude/rules/harness/.harness-rules.first.json': '',
        '.claude/rules/harness/foreign.md': 'another owner\n',
        '.gitignore': '.claude/rules/\n',
      });

      const target = yield* targetIn(cwd);

      yield* rulesStart(optionsFor(harness), {
        cwd,
        entry: FIRST,
      });

      const kept = yield* filesBelow(target);
      const manifest = yield* fileSystem.readFileString(`${target}/.harness-rules.first.json`);

      assert.deepStrictEqual(kept, ['a.md: rule', 'foreign.md: another owner']);
      assert.strictEqual(manifest, '{"files":["a.md"]}');
    });
  });

  it.effect('removes at the next sync a file its source dropped that an interrupted sync left in the target', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const harness = yield* temporaryDirectory({
        'rules/dropped.md': 'dropped\n',
        'rules/kept.md': 'kept\n',
      });

      const cwd = yield* gitRepository();
      const target = yield* targetIn(cwd);

      const session = {
        cwd,
      };

      yield* rulesStart(optionsFor(harness), session);
      yield* fileSystem.remove(`${harness}/rules/dropped.md`);
      yield* rulesStart(optionsFor(harness), session).pipe(Effect.provideService(FileSystem.FileSystem, unremovable(fileSystem, 'dropped.md')));
      const interrupted = yield* filesBelow(target);
      yield* rulesStart(optionsFor(harness), session);
      const synced = yield* filesBelow(target);

      assert.deepStrictEqual(interrupted, ['dropped.md: dropped', 'kept.md: kept']);
      assert.deepStrictEqual(synced, ['kept.md: kept']);
    });
  });

  it.effect('writes no rule, adds nothing to the exclude file of the repository and warns of nothing as a dry run', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const harness = yield* temporaryDirectory({
        'rules/a.md': 'a\n',
      });

      const cwd = yield* gitRepository();
      const target = yield* targetIn(cwd);
      const before = yield* filesBelow(`${cwd}/.git/info`);

      const context = yield* rulesStart(optionsFor(harness), {
        cwd,
      }).pipe(Effect.provideService(DryRun, true));

      const after = yield* filesBelow(`${cwd}/.git/info`);
      const written = yield* fileSystem.exists(target);

      assert.notInclude(context, 'git does not ignore');
      assert.deepStrictEqual(after, before);
      assert.isFalse(written);
    });
  });
});
