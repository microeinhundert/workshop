import { assert, layer } from '@effect/vitest';
import { temporaryDirectory, withEnvironment } from '@microeinhundert/test-kit';
import { Effect, Match, Option } from 'effect';

import { HookInputSchema, SessionIdSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { appliesTo } from '#src/features/hook/model/policy.ts';
import { recordTouch, sessionTouches, touchPolicy } from '#src/features/session/lib/touches.ts';
import { preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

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
        raw: {},
      };
    }),
    Match.orElse(() => {
      return {
        command: Option.none(),
        filePath: Option.some(file),
        notebookPath: Option.none(),
        raw: {},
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
    sessionId: SessionIdSchema.make('session-1'),
    toolInput: toolInputOf(toolName, file),
    toolName,
    toolResponse: Option.none(),
    toolUseId: Option.none(),
    transcriptPath: `${cwd}/transcript.jsonl`,
  });
};

/**
 * A `PostToolUse` call of Bash with the given command, from the given folder.
 */
const ran = (cwd: string, command: string) => {
  return HookInputSchema.cases.PostToolUse.make({
    agentId: Option.none(),
    agentType: Option.none(),
    cwd,
    sessionId: SessionIdSchema.make('session-1'),
    toolInput: {
      command: Option.some(command),
      filePath: Option.none(),
      notebookPath: Option.none(),
      raw: {},
    },
    toolName: 'Bash',
    toolResponse: Option.none(),
    toolUseId: Option.none(),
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

  it.effect('a commit through Bash records the branch', () => {
    return Effect.gen(function* () {
      const root = yield* repositoryOn('ref: refs/heads/feature/login\n');
      const call = ran(root, 'git add -A && git commit -m "Add the login form"');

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

  it.effect('a commit records the working copy it runs in, after `cd` or through `git -C` and global options', () => {
    return Effect.gen(function* () {
      const session = yield* repositoryOn('ref: refs/heads/main\n');
      const other = yield* repositoryOn('ref: refs/heads/fix/typo\n');
      const third = yield* repositoryOn('ref: refs/heads/docs\n');
      const fourth = yield* repositoryOn('ref: refs/heads/chore/deps\n');

      yield* touchPolicy.run(ran(session, `cd ${other} && git commit -m fix`));
      yield* touchPolicy.run(ran(session, `git --no-pager -c core.editor=true -C ${third} commit --amend --no-edit`));
      yield* touchPolicy.run(ran(session, `git -C ${fourth}/src -C .. commit -m deps`));

      const touches = yield* sessionTouches(ran(session, ''));

      assert.sameDeepMembers(
        [...touches],
        [
          {
            branch: 'fix/typo',
            root: other,
          },
          {
            branch: 'docs',
            root: third,
          },
          {
            branch: 'chore/deps',
            root: fourth,
          },
        ],
      );
    }).pipe(withEnvironment({}));
  });

  it.effect('a commit pointed at another working copy with `--git-dir` and `--work-tree`, or `GIT_WORK_TREE`, records that one', () => {
    return Effect.gen(function* () {
      const session = yield* repositoryOn('ref: refs/heads/main\n');
      const other = yield* repositoryOn('ref: refs/heads/fix/typo\n');
      const third = yield* repositoryOn('ref: refs/heads/docs\n');

      yield* touchPolicy.run(ran(session, `git --git-dir=${other}/.git --work-tree=${other} commit -m fix`));
      yield* touchPolicy.run(ran(session, `GIT_DIR=${third}/.git GIT_WORK_TREE=${third} git commit -m docs`));

      const touches = yield* sessionTouches(ran(session, ''));

      assert.sameDeepMembers(
        [...touches],
        [
          {
            branch: 'fix/typo',
            root: other,
          },
          {
            branch: 'docs',
            root: third,
          },
        ],
      );
    }).pipe(withEnvironment({}));
  });

  it.effect('a commit in a pipe, behind a wrapper or in a command substitution records the branch, each working copy once', () => {
    return Effect.gen(function* () {
      const session = yield* repositoryOn('ref: refs/heads/main\n');
      const other = yield* repositoryOn('ref: refs/heads/fix/typo\n');

      yield* touchPolicy.run(ran(session, `env GIT_EDITOR=true git commit -m one | cat; echo "$(git -C ${other} commit -m two)"; git commit -m three`));

      const touches = yield* sessionTouches(ran(session, ''));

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

  it.effect('a read-only command records nothing, nor does a commit only quoted in another command', () => {
    return Effect.gen(function* () {
      const root = yield* repositoryOn('ref: refs/heads/main\n');

      yield* touchPolicy.run(ran(root, 'git log --oneline -3'));
      yield* touchPolicy.run(ran(root, 'echo "git commit -m nothing"'));
      yield* touchPolicy.run(ran(root, 'git -c commit.gpgsign=false status'));

      const touches = yield* sessionTouches(ran(root, ''));

      assert.deepStrictEqual(touches, []);
    }).pipe(withEnvironment({}));
  });

  it('runs after the edit tools and Bash only, never before a tool runs', () => {
    assert.isTrue(appliesTo(touchPolicy, edited('/work', 'Edit', '/work/a.ts')));
    assert.isTrue(appliesTo(touchPolicy, ran('/work', 'git commit -m fix')));
    assert.isFalse(appliesTo(touchPolicy, edited('/work', 'Read', '/work/a.ts')));
    assert.isFalse(appliesTo(touchPolicy, preToolUse('git commit -m fix')));
  });
});
