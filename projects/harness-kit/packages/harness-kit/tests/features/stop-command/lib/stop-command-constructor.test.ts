import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/test-kit/shared/lib/hermetic-git.ts';
import { writeFiles } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Effect } from 'effect';

import { recordTouch } from '#src/features/session/lib/touches.ts';
import { clonedRepository, commitAll } from '#tests/helpers/git-repositories.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';
import { blockText, stopIn } from '#tests/helpers/stop-answers.ts';
import { callsIn, checkAnswer, DATED_TRANSCRIPT, optionsFor, toolsWith, touchedClone } from '#tests/helpers/stop-command-world.ts';

layer(SESSION_STATE_LAYER)('stop-command scope', (it) => {
  it.effect('scope: a change outside `whenChanged` passes without running anything', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* touchedClone('1');
      yield* writeFiles(root, {
        'docs/guide.md': 'draft',
      });

      const decision = yield* checkAnswer(root, tools, optionsFor(tools));
      const calls = yield* callsIn(tools);

      assert.strictEqual(decision._tag, 'Allow');
      assert.deepStrictEqual(calls, []);
    }).pipe(withEnvironment({}));
  });

  it.effect('an uncommitted edit fires: the command runs on `{diff_base}`, and a failure blocks with its output and log', () => {
    return Effect.gen(function* () {
      const { first, root, tools } = yield* touchedClone('1');
      yield* writeFiles(root, {
        'apps/web/form.ts': 'export {};',
      });

      const decision = yield* checkAnswer(root, tools, optionsFor(tools));
      const calls = yield* callsIn(tools);

      assert.deepStrictEqual(calls, [first]);
      assert.strictEqual(decision._tag, 'BlockStop');
      assert.include(blockText(decision), `\`sh ${tools}/check.sh ${first}\` failed (exit 1)`);
      assert.include(blockText(decision), 'lint run 1 mode=\n');
      assert.include(blockText(decision), '.git/harness-kit/session-1/stop-output/lint.log');
    }).pipe(withEnvironment({}));
  });

  it.effect('a commit inherited before the session start is not checked; a commit during the session is', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* touchedClone('');
      yield* writeFiles(root, {
        'apps/web/old.ts': 'export {};',
      });
      const inherited = yield* commitAll(root, 'Inherited work', '2026-01-15T10:00:00Z');
      const before = yield* checkAnswer(root, tools, optionsFor(tools));
      const notRun = yield* callsIn(tools);

      yield* writeFiles(root, {
        'apps/web/new.ts': 'export {};',
      });
      yield* commitAll(root, 'Session work', '2026-02-02T10:00:00Z');
      const during = yield* checkAnswer(root, tools, optionsFor(tools));
      const run = yield* callsIn(tools);

      assert.strictEqual(before._tag, 'Allow');
      assert.deepStrictEqual(notRun, []);
      assert.strictEqual(during._tag, 'Allow');
      assert.deepStrictEqual(run, [inherited]);
    }).pipe(withEnvironment({}));
  });

  it.effect('an unparseable start date falls back to the merge base, and the check fires', () => {
    return Effect.gen(function* () {
      const repository = yield* clonedRepository();
      const tools = yield* toolsWith('', '{"type":"user","timestamp":"yesterday"}\n');
      yield* git(repository.root, ['checkout', '--quiet', '-b', 'feature/login']);
      yield* recordTouch(stopIn(repository.root, tools), repository.root);
      yield* writeFiles(repository.root, {
        'apps/web/old.ts': 'export {};',
      });
      yield* commitAll(repository.root, 'Earlier work', '2026-01-15T10:00:00Z');

      yield* checkAnswer(repository.root, tools, optionsFor(tools));
      const calls = yield* callsIn(tools);

      assert.deepStrictEqual(calls, [repository.first]);
    }).pipe(withEnvironment({}));
  });

  it.effect('a branch sitting on its merge base while main moved on passes, with and without a dated transcript', () => {
    return Effect.gen(function* () {
      const { first, root } = yield* clonedRepository();
      yield* writeFiles(root, {
        'apps/web/main.ts': 'export {};',
      });
      yield* commitAll(root, 'Main moves on', '2026-02-03T10:00:00Z');
      yield* git(root, ['push', '--quiet']);
      yield* git(root, ['checkout', '--quiet', '-b', 'feature/login', first]);
      const dated = yield* toolsWith('1', DATED_TRANSCRIPT);
      const undated = yield* toolsWith('1', '');
      yield* recordTouch(stopIn(root, dated), root);

      const withDate = yield* checkAnswer(root, dated, optionsFor(dated));
      const withoutDate = yield* checkAnswer(root, undated, optionsFor(undated));
      const calls = yield* callsIn(dated);
      const undatedCalls = yield* callsIn(undated);

      assert.strictEqual(withDate._tag, 'Allow');
      assert.strictEqual(withoutDate._tag, 'Allow');
      assert.deepStrictEqual([...calls, ...undatedCalls], []);
    }).pipe(withEnvironment({}));
  });

  it.effect('a branch cut from another parent is scoped to its own fork point', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* touchedClone('');
      yield* git(root, ['checkout', '--quiet', '-b', 'parent']);
      yield* writeFiles(root, {
        'apps/web/parent.ts': 'export {};',
      });
      const forkPoint = yield* commitAll(root, 'Parent work', '2026-02-02T10:00:00Z');
      yield* git(root, ['push', '--quiet', '-u', 'origin', 'parent']);
      yield* git(root, ['checkout', '--quiet', '-b', 'feature/child']);
      yield* writeFiles(root, {
        'apps/web/child.ts': 'export {};',
      });

      yield* checkAnswer(root, tools, {
        ...optionsFor(tools),
        diffBase: [
          {
            mergeBase: 'origin/parent',
          },
        ],
      });
      const calls = yield* callsIn(tools);

      assert.deepStrictEqual(calls, [forkPoint]);
    }).pipe(withEnvironment({}));
  });

  it.effect('without a diff base the fallback command runs on the whole tree', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* touchedClone('');
      yield* writeFiles(root, {
        'docs/guide.md': 'draft',
      });

      const decision = yield* checkAnswer(root, tools, {
        ...optionsFor(tools),
        diffBase: [
          {
            mergeBase: 'origin/missing',
          },
        ],
        fallbackRun: `sh ${tools}/check.sh whole-tree`,
      });

      const calls = yield* callsIn(tools);

      assert.strictEqual(decision._tag, 'Allow');
      assert.deepStrictEqual(calls, ['whole-tree']);
    }).pipe(withEnvironment({}));
  });

  it.effect('without a diff base or a fallback, the changes since HEAD are checked against HEAD', () => {
    return Effect.gen(function* () {
      const { first, root, tools } = yield* touchedClone('');
      yield* writeFiles(root, {
        'apps/web/form.ts': 'export {};',
      });

      yield* checkAnswer(root, tools, {
        ...optionsFor(tools),
        diffBase: [
          {
            ref: 'origin/missing',
          },
        ],
      });
      const calls = yield* callsIn(tools);

      assert.deepStrictEqual(calls, [first]);
    }).pipe(withEnvironment({}));
  });

  it.effect('a changed workspace without its required file blocks naming the install, and nothing runs', () => {
    return Effect.gen(function* () {
      const { root, tools } = yield* touchedClone('');
      yield* writeFiles(root, {
        'apps/web/form.ts': 'export {};',
      });

      const decision = yield* checkAnswer(root, tools, {
        ...optionsFor(tools),
        require: {
          file: 'node_modules/.bin/turbo',
          hint: 'npm ci',
        },
      });

      const calls = yield* callsIn(tools);

      assert.strictEqual(decision._tag, 'BlockStop');
      assert.include(blockText(decision), 'node_modules/.bin/turbo');
      assert.include(blockText(decision), 'npm ci');
      assert.deepStrictEqual(calls, []);
    }).pipe(withEnvironment({}));
  });
});
