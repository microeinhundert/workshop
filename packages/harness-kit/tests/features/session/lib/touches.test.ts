import { assert, layer } from '@effect/vitest';
import { temporaryDirectory } from '@studio/test-kit/shared/lib/temporary-files.ts';
import { Effect, Match, Option } from 'effect';

import { HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { appliesTo } from '#src/features/hook/model/policy.ts';
import { recordTouch, sessionTouches, touchPolicy } from '#src/features/session/lib/touches.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { SESSION_STATE_LAYER, withEnvironment } from '#tests/helpers/session-state.ts';

/**
 * The tool input of an edit tool on the given file: a notebook's path for `NotebookEdit`, a file's for the others.
 */
const toolInputOf = (toolName: string, file: string) => {
  return Match.value(toolName).pipe(
    Match.when('NotebookEdit', () => {
      return {
        command: Option.none(),
        filePath: Option.none(),
        notebookPath: Option.some(file),
      };
    }),
    Match.orElse(() => {
      return {
        command: Option.none(),
        filePath: Option.some(file),
        notebookPath: Option.none(),
      };
    }),
  );
};

/**
 * A `PostToolUse` call of the given edit tool on the given file, from the given folder.
 */
const edited = (cwd: string, toolName: string, file: string) => {
  return HookInputSchema.cases.PostToolUse.make({
    agentId: Option.none(),
    agentType: Option.none(),
    cwd,
    event: 'PostToolUse',
    sessionId: SessionIdSchema.make('session-1'),
    toolInput: toolInputOf(toolName, file),
    toolName,
    transcriptPath: `${cwd}/transcript.jsonl`,
  });
};

/**
 * A repository on the given branch, with a source file, in a temporary folder.
 */
const repositoryOn = (head: string) => {
  return temporaryDirectory({
    '.git/HEAD': head,
    'src/main.ts': '',
  });
};

layer(SESSION_STATE_LAYER)('touches', (it) => {
  it.effect('an edit in a repository records the branch', () => {
    return Effect.gen(function* () {
      const root = yield* repositoryOn('ref: refs/heads/feature/login\n');
      const call = edited(root, 'Edit', `${root}/src/main.ts`);

      yield* touchPolicy.run(call);

      const touches = yield* sessionTouches(call);

      assert.deepStrictEqual(touches, [
        {
          branch: 'feature/login',
          root,
        },
      ]);
    }).pipe(withEnvironment({}));
  });

  it.effect('records each working copy and branch once, by the edited file’s folder, a relative path and a notebook included', () => {
    return Effect.gen(function* () {
      const session = yield* repositoryOn('ref: refs/heads/main\n');
      const other = yield* repositoryOn('ref: refs/heads/fix/typo\n');

      yield* touchPolicy.run(edited(session, 'Write', 'src/main.ts'));
      yield* touchPolicy.run(edited(session, 'MultiEdit', `${session}/src/main.ts`));
      yield* touchPolicy.run(edited(session, 'NotebookEdit', `${other}/src/analysis.ipynb`));

      const touches = yield* sessionTouches(edited(session, 'Edit', ''));

      assert.sameDeepMembers(
        [...touches],
        [
          {
            branch: 'main',
            root: session,
          },
          {
            branch: 'fix/typo',
            root: other,
          },
        ],
      );
    }).pipe(withEnvironment({}));
  });

  it.effect('an edit outside a repository records nothing', () => {
    return Effect.gen(function* () {
      const temporary = yield* temporaryDirectory();

      const folder = yield* temporaryDirectory({
        'notes.md': '',
      });

      const call = edited(folder, 'Edit', `${folder}/notes.md`);

      const environment = withEnvironment({
        TMPDIR: temporary,
      });

      const touch = yield* recordTouch(call, folder).pipe(environment);
      const touches = yield* sessionTouches(call).pipe(environment);

      assert.deepStrictEqual(touch, Option.none());
      assert.deepStrictEqual(touches, []);
    });
  });

  it.effect('an edit on a detached HEAD records nothing', () => {
    return Effect.gen(function* () {
      const root = yield* repositoryOn('0123456789abcdef0123456789abcdef01234567\n');
      const call = edited(root, 'Edit', `${root}/src/main.ts`);

      yield* touchPolicy.run(call);

      const touches = yield* sessionTouches(call);

      assert.deepStrictEqual(touches, []);
    }).pipe(withEnvironment({}));
  });

  it('runs after the edit tools only, never on a Bash call or before a tool runs', () => {
    assert.isTrue(appliesTo(touchPolicy, edited('/work', 'Edit', '/work/a.ts')));
    assert.isFalse(appliesTo(touchPolicy, edited('/work', 'Bash', '/work/a.ts')));
    assert.isFalse(appliesTo(touchPolicy, preToolUse('git commit -m fix')));
  });
});
