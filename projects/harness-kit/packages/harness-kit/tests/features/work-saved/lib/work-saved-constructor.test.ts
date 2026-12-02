import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect, FileSystem, Schema } from 'effect';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { makeProjectResolver } from '#src/features/project/lib/configured-resolver.ts';
import { PolicyRoot } from '#src/features/project/model/policy-root.ts';
import { ProjectResolver } from '#src/features/project/model/project-resolver.ts';
import { recordTouch } from '#src/features/session/lib/touches.ts';
import { WORK_SAVED_CONSTRUCTOR } from '#src/features/work-saved/lib/work-saved-constructor.ts';
import { GitFailed } from '#src/shared/model/git-failures.ts';
import { clonedRepository, commitAll } from '#tests/helpers/git-repositories.ts';
import { catalogSettings, placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';
import { blockText, stopIn } from '#tests/helpers/stop-answers.ts';

/**
 * A stop of the session in the given working copy, its transcript outside it.
 */
const stopOutside = Effect.fnUntraced(function* (root: string) {
  const transcripts = yield* temporaryDirectory({
    'transcript.jsonl': '',
  });

  return stopIn(root, transcripts);
});

/**
 * The work-saved Policy's answer to a stop in the given working copy, with the given options, run as the kit runs a
 * configured Policy in that folder.
 */
const workSavedAnswer = Effect.fnUntraced(function* (root: string, options: Schema.Json = {}) {
  const rule = yield* Effect.fromResult(
    WORK_SAVED_CONSTRUCTOR.requireRule(options, {
      id: PolicyIdSchema.make('work-saved'),
    }),
  );

  const stop = yield* stopOutside(root);

  return yield* rule.run(stop).pipe(placedAt(root));
});

/**
 * A clone of a repository with a branch `feature/login` checked out, which the session touched, and a stop in it.
 */
const touchedFeatureBranch = Effect.gen(function* () {
  const repository = yield* clonedRepository();
  yield* git(repository.root, ['checkout', '--quiet', '-b', 'feature/login']);
  const stop = yield* stopOutside(repository.root);
  yield* recordTouch(stop, repository.root);

  return repository;
});

layer(SESSION_STATE_LAYER)('work-saved', (it) => {
  it.effect('a session that recorded nothing owes nothing', () => {
    return Effect.gen(function* () {
      const { root } = yield* clonedRepository();
      yield* git(root, ['checkout', '--quiet', '-b', 'feature/login']);
      yield* writeFiles(root, {
        'notes.md': 'draft',
      });

      const decision = yield* workSavedAnswer(root);

      assert.strictEqual(decision._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('a clean, pushed branch owes nothing', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;
      yield* commitAll(root, 'Add the login form', '2026-01-02T10:00:00Z');
      yield* git(root, ['push', '--quiet', '-u', 'origin', 'feature/login']);

      const decision = yield* workSavedAnswer(root);

      assert.strictEqual(decision._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('an uncommitted file blocks with "Commit the 1 changed file(s)" and "without asking"; the same state blocks once', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;
      yield* writeFiles(root, {
        'login.ts': 'export {};',
      });

      const first = yield* workSavedAnswer(root);
      const again = yield* workSavedAnswer(root);

      assert.strictEqual(first._tag, 'BlockStop');
      assert.include(blockText(first), 'feature/login');
      assert.include(blockText(first), 'Commit the 1 changed file(s)');
      assert.include(blockText(first), 'without asking');
      assert.strictEqual(again._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('a commit past the upstream gives "Push: git push"; a pushed branch owes nothing', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;
      yield* git(root, ['push', '--quiet', '-u', 'origin', 'feature/login']);
      yield* writeFiles(root, {
        'login.ts': 'export {};',
      });
      yield* commitAll(root, 'Add the login form', '2026-01-02T10:00:00Z');

      const ahead = yield* workSavedAnswer(root);
      yield* git(root, ['push', '--quiet']);
      const pushed = yield* workSavedAnswer(root);

      assert.include(blockText(ahead), 'Push: git push\n');
      assert.include(blockText(ahead), '1 commit(s) not pushed');
      assert.notInclude(blockText(ahead), 'Commit the');
      assert.strictEqual(pushed._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('a branch never pushed gives `git push -u origin HEAD`', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;
      yield* commitAll(root, 'Add the login form', '2026-01-02T10:00:00Z');

      const decision = yield* workSavedAnswer(root);

      assert.include(blockText(decision), 'Push: git push -u origin HEAD');
    }).pipe(withEnvironment({}));
  });

  it.effect('a merge, rebase, cherry-pick or revert in progress owes nothing', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;
      const fileSystem = yield* FileSystem.FileSystem;
      yield* writeFiles(root, {
        'login.ts': 'export {};',
      });

      const answers = yield* Effect.forEach(
        ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge/head-name', 'rebase-apply/head-name'],
        Effect.fnUntraced(function* (marker: string) {
          yield* writeFiles(`${root}/.git`, {
            [marker]: 'in progress',
          });

          const decision = yield* workSavedAnswer(root);
          yield* fileSystem.remove(`${root}/.git/${marker}`);

          return decision._tag;
        }),
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(answers, ['Allow', 'Allow', 'Allow', 'Allow', 'Allow']);
    }).pipe(withEnvironment({}));
  });

  it.effect('a turn on a protected branch owes nothing, nor on a deploy branch of the repository’s project', () => {
    return Effect.gen(function* () {
      const { root } = yield* clonedRepository();
      const stop = yield* stopOutside(root);
      yield* recordTouch(stop, root);
      yield* writeFiles(root, {
        'notes.md': 'draft',
      });
      const onMain = yield* workSavedAnswer(root);

      yield* git(root, ['checkout', '--quiet', '-b', 'release/2026']);
      yield* recordTouch(stop, root);

      const resolver = yield* makeProjectResolver(
        catalogSettings({
          explicit: 'api',
        }),
      );

      const rule = yield* Effect.fromResult(
        WORK_SAVED_CONSTRUCTOR.requireRule(
          {},
          {
            id: PolicyIdSchema.make('work-saved'),
          },
        ),
      );

      const onDeploy = yield* rule.run(stop).pipe(
        Effect.provideService(ProjectResolver, resolver),
        Effect.provideService(
          PolicyRoot,
          PolicyRoot.of({
            root,
          }),
        ),
      );

      assert.strictEqual(onMain._tag, 'Allow');
      assert.strictEqual(onDeploy._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('the protected branches are configurable', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;
      yield* writeFiles(root, {
        'login.ts': 'export {};',
      });

      const decision = yield* workSavedAnswer(root, {
        protectedBranches: ['feature/*'],
      });

      assert.strictEqual(decision._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('a touched branch that is no longer checked out is judged by its unpushed commits', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;
      yield* commitAll(root, 'Add the login form', '2026-01-02T10:00:00Z');
      yield* git(root, ['checkout', '--quiet', '-b', 'feature/other']);
      yield* writeFiles(root, {
        'untouched.md': 'not the session’s',
      });

      const decision = yield* workSavedAnswer(root);

      assert.include(blockText(decision), 'feature/login');
      assert.include(blockText(decision), 'Push: git push -u origin feature/login');
      assert.notInclude(blockText(decision), 'Commit the');
    }).pipe(withEnvironment({}));
  });

  it.effect('a touched branch that was deleted since owes nothing', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;
      yield* commitAll(root, 'Add the login form', '2026-01-02T10:00:00Z');
      yield* git(root, ['checkout', '--quiet', 'main']);
      yield* git(root, ['branch', '--quiet', '-D', 'feature/login']);

      const decision = yield* workSavedAnswer(root);

      assert.strictEqual(decision._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('`require: [committed]` lets unpushed commits stay local', () => {
    return Effect.gen(function* () {
      const { root } = yield* touchedFeatureBranch;
      yield* commitAll(root, 'Add the login form', '2026-01-02T10:00:00Z');

      const decision = yield* workSavedAnswer(root, {
        require: ['committed'],
      });

      assert.strictEqual(decision._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('a working copy git cannot read fails the check, which fails open', () => {
    return Effect.gen(function* () {
      const root = yield* temporaryDirectory({
        '.git/HEAD': 'ref: refs/heads/feature/login\n',
      });

      const stop = yield* stopOutside(root);
      yield* recordTouch(stop, root);

      const rule = yield* Effect.fromResult(
        WORK_SAVED_CONSTRUCTOR.requireRule(
          {},
          {
            id: PolicyIdSchema.make('work-saved'),
          },
        ),
      );

      const failure = yield* rule.run(stop).pipe(placedAt(root), Effect.flip);

      assert.isTrue(Schema.is(GitFailed)(failure));
      assert.strictEqual(WORK_SAVED_CONSTRUCTOR.failMode, 'open');
    }).pipe(withEnvironment({}));
  });

  it('is a built-in constructor', () => {
    assert.include(BUILT_IN_CONSTRUCTORS, WORK_SAVED_CONSTRUCTOR);
  });
});
