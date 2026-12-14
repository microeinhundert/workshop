import { assert, layer } from '@effect/vitest';
import { withEnvironment, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, PlatformError, type Schema } from 'effect';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { PolicyIdSchema } from '#src/features/hook/model/policy.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { touchPolicy } from '#src/features/session/lib/touches.ts';
import { postToolUseEdit } from '#src/features/testing/lib/hook-payloads.ts';
import { answerText } from '#tests/helpers/command-guards.ts';
import { clonedRepository, commitAll, GIT_SCENARIO_TIMEOUT } from '#tests/helpers/git-repositories.ts';
import { bashAfter, bashBefore } from '#tests/helpers/hand-off-checks.ts';
import { placedAt } from '#tests/helpers/project-repositories.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * The rule of `stage-scope` with the given options.
 */
const stageScopeRule = Effect.fnUntraced(function* (options: Schema.Json = {}) {
  const constructor = yield* Effect.fromOption(
    Array.findFirst(BUILT_IN_CONSTRUCTORS, (candidate) => {
      return candidate.name === 'stage-scope';
    }),
  ).pipe(Effect.orDie);

  return yield* Effect.fromResult(
    constructor.requireRule(options, {
      id: PolicyIdSchema.make('stage-scope'),
    }),
  );
});

/**
 * A finished `Write` of the session in the given folder: the session records the file as its own.
 */
const wrote = (root: string, file: string): HookInput => {
  return {
    ...postToolUseEdit(`${root}/${file}`),
    cwd: root,
  };
};

/**
 * What the Policy answers to the Bash command the session is about to run in the clone, as its refusal text, or
 * `allow`.
 */
const answer = Effect.fnUntraced(function* (root: string, command: string, options: Schema.Json = {}) {
  const rule = yield* stageScopeRule(options);
  const decision = yield* rule.run(bashBefore(command, root)).pipe(placedAt(root));

  return answerText(decision);
});

/**
 * A clone where the session wrote `mine.txt` (recorded through the touch Policy), and another session left `theirs.txt`
 * and `docs/theirs.md`.
 */
const sharedClone = Effect.fnUntraced(function* () {
  const repository = yield* clonedRepository();
  const { root } = repository;
  yield* writeFiles(root, {
    'docs/theirs.md': 'x',
    'mine.txt': 'x',
    'theirs.txt': 'x',
  });

  yield* touchPolicy.run(wrote(root, 'mine.txt'));

  return repository;
});

/**
 * Runs an effect on the session state it has, which cannot claim an entry of a session.
 */
const withoutClaims = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.provideServiceEffect(
    effect,
    SessionState,
    SessionState.useSync((sessionState) => {
      return SessionState.of({
        ...sessionState,
        once: () => {
          return Effect.fail(
            PlatformError.systemError({
              _tag: 'PermissionDenied',
              method: 'writeFileString',
              module: 'FileSystem',
            }),
          );
        },
      });
    }),
  );
};

layer(SESSION_STATE_LAYER)('stage-scope', (it) => {
  it.effect(
    'passes a sweep of only the files the session wrote, by a write tool or a Bash redirection',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* clonedRepository();
        yield* writeFiles(root, {
          'a.txt': 'x',
          'b.txt': 'x',
        });

        yield* touchPolicy.run(wrote(root, 'a.txt'));
        yield* touchPolicy.run(bashAfter('echo x > b.txt', root));

        const added = yield* answer(root, 'git add -A');
        const committed = yield* answer(root, 'git add . && git commit -m x');

        assert.strictEqual(added, 'allow');
        assert.strictEqual(committed, 'allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'refuses a broad stage that would sweep in a file the session never wrote, naming it and git add <files>',
    () => {
      return Effect.gen(function* () {
        const answers = yield* Effect.forEach(
          ['git add -A', 'git add --all', 'git add .', 'git add :/', 'git add docs', 'git -C . add -A'],
          (command) => {
            return Effect.gen(function* () {
              const { root } = yield* sharedClone();

              return yield* answer(root, command);
            });
          },
          {
            concurrency: 1,
          },
        );

        const first = answers[0] ?? '';

        assert.isFalse(Array.contains(answers, 'allow'));
        assert.include(first, 'theirs.txt');
        assert.include(first, 'docs/theirs.md');
        assert.notInclude(first, 'mine.txt');
        assert.include(first, 'git add <files>');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT * 3,
  );

  it.effect(
    'refuses git commit -a, -am and --all over a modified tracked file the session never wrote',
    () => {
      return Effect.gen(function* () {
        const answers = yield* Effect.forEach(
          ['git commit -a -m x', 'git commit -am x', 'git commit --all -m x', 'git commit -m x'],
          (command) => {
            return Effect.gen(function* () {
              const { root } = yield* clonedRepository();
              yield* writeFiles(root, {
                'tracked.txt': 'one',
              });

              yield* commitAll(root, 'tracked', '2026-01-02T10:00:00Z');
              yield* writeFiles(root, {
                'tracked.txt': 'two',
              });

              yield* touchPolicy.run(wrote(root, 'other.txt'));

              return yield* answer(root, command);
            });
          },
          {
            concurrency: 1,
          },
        );

        assert.include(answers[0] ?? '', 'tracked.txt');
        assert.include(answers[1] ?? '', 'tracked.txt');
        assert.include(answers[2] ?? '', 'tracked.txt');
        assert.strictEqual(answers[3], 'allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT * 4,
  );

  it.effect(
    'refuses the same set of foreign files once, so repeating the command confirms it, and refuses a new set again',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* sharedClone();

        const first = yield* answer(root, 'git add -A');
        const again = yield* answer(root, 'git add -A');

        yield* writeFiles(root, {
          'newcomer.txt': 'x',
        });

        const changed = yield* answer(root, 'git add -A');

        assert.include(first, 'theirs.txt');
        assert.strictEqual(again, 'allow');
        assert.include(changed, 'newcomer.txt');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'passes a narrow pathspec, a stash, a dry run and other git commands, whatever the working copy holds',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* sharedClone();

        const answers = yield* Effect.forEach(
          ['git add mine.txt', 'git add theirs.txt', 'git add -n .', 'git stash', 'git status', 'git diff', 'git commit -m x'],
          (command) => {
            return answer(root, command);
          },
          {
            concurrency: 1,
          },
        );

        assert.deepStrictEqual(Array.dedupe(answers), ['allow']);
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT * 2,
  );

  it.effect(
    'reads the files a stage from a subfolder lists against that folder',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* clonedRepository();
        yield* writeFiles(root, {
          'sub/a.txt': 'x',
          'top.txt': 'x',
        });

        yield* touchPolicy.run(wrote(root, 'sub/a.txt'));
        yield* touchPolicy.run(wrote(root, 'top.txt'));

        const decision = yield* answer(`${root}/sub`, 'git add -A');

        assert.strictEqual(decision, 'allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'does not refuse a session with no record yet, as when the kit was installed mid-session',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* clonedRepository();
        yield* writeFiles(root, {
          'theirs.txt': 'x',
        });

        const decision = yield* answer(root, 'git add -A');

        assert.strictEqual(decision, 'allow');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'caps the files it lists',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* sharedClone();

        const text = yield* answer(root, 'git add -A', {
          limit: 1,
        });

        assert.include(text, 'and 1 more');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );

  it.effect(
    'fails, for its fail mode to answer, where the refusal cannot be recorded, and refuses the same stage once it can',
    () => {
      return Effect.gen(function* () {
        const { root } = yield* sharedClone();

        const unrecorded = yield* answer(root, 'git add -A').pipe(withoutClaims, Effect.flip);
        const next = yield* answer(root, 'git add -A');

        assert.include(unrecorded.message, 'PermissionDenied');
        assert.include(next, 'theirs.txt');
      }).pipe(withEnvironment({}));
    },
    GIT_SCENARIO_TIMEOUT,
  );
});
