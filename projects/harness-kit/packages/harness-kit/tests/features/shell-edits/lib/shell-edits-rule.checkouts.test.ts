import { assert, layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Effect, Option, Struct } from 'effect';

import { bashAfter, bashBefore, formatOutcome, type FormatProject } from '#tests/helpers/format-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { A_CHANGED, editsProject, type Files, withoutStep, worktreeOf } from '#tests/helpers/shell-edits-project.ts';

/**
 * A new text for the tracked `README.md`.
 */
const README_CHANGED: Files = {
  'README.md': '# Read me\n',
};

/**
 * What a note says before its step of a call that changed `src/a.ts` with `sed` and nothing else.
 */
const NAMES_A = Option.some('This Bash call changed a tracked file through `sed`: `src/a.ts`');

/**
 * A Bash call of the agent: its command, the folder it starts in and the one the shell is in once it ended.
 */
interface AgentCall {
  readonly command: string;
  readonly from: string;
  readonly to: string;
}

/**
 * A Bash call that starts and ends in the given folder.
 */
const callIn = (folder: string, command: string): AgentCall => {
  return {
    command,
    from: folder,
    to: folder,
  };
};

/**
 * The note the project's Policies gave the agent after a Bash call, without
 * its step, while which the given writes were made; none where they gave none.
 */
const noteAfter = Effect.fnUntraced(function* <Failure, Requirements>(project: FormatProject, call: AgentCall, writes: Effect.Effect<void, Failure, Requirements>) {
  yield* formatOutcome(project, bashBefore(call.from, call.command));
  yield* writes;
  const outcome = yield* formatOutcome(project, bashAfter(call.to, call.command));

  return Option.map(outcome.verdict.context, withoutStep);
});

layer(SESSION_STATE_LAYER)('shell-edits in another checkout than the session', (it) => {
  it.effect('says nothing after a call of an agent in a worktree while another session changed the main checkout', () => {
    return Effect.gen(function* () {
      const project = yield* editsProject();
      const worktree = yield* worktreeOf(project);

      const elsewhere = writeFiles(project.root, Struct.assign(A_CHANGED, README_CHANGED));

      const note = yield* noteAfter(project, callIn(worktree, 'sed -n 1,20p src/a.ts'), elsewhere);

      assert.deepStrictEqual(note, Option.none());
    });
  });

  it.effect('names the file a call of an agent in a worktree changed there, and none another session changed meanwhile', () => {
    return Effect.gen(function* () {
      const project = yield* editsProject();
      const worktree = yield* worktreeOf(project);
      const writes = Effect.andThen(writeFiles(project.root, README_CHANGED), writeFiles(worktree, A_CHANGED));

      const note = yield* noteAfter(project, callIn(`${worktree}/src`, 'sed -i "" s/1/2/ a.ts'), writes);

      assert.deepStrictEqual(note, NAMES_A);
    });
  });

  it.effect('judges the checkout a call started in where its command moved the shell to another one', () => {
    return Effect.gen(function* () {
      const project = yield* editsProject();
      const worktree = yield* worktreeOf(project);
      const writes = Effect.andThen(writeFiles(project.root, README_CHANGED), writeFiles(worktree, A_CHANGED));

      const note = yield* noteAfter(
        project,
        {
          command: `sed -i "" s/1/2/ src/a.ts && cd ${project.root}`,
          from: worktree,
          to: project.root,
        },
        writes,
      );

      assert.deepStrictEqual(note, NAMES_A);
    });
  });

  it.effect('names the file a line wrote by a path relative to the folder it started in or moved to, where the shell stays in another', () => {
    return Effect.gen(function* () {
      const project = yield* editsProject();

      const note = yield* noteAfter(
        project,
        {
          command: 'cd src && printf x > a.ts',
          from: project.root,
          to: `${project.root}/src`,
        },
        writeFiles(project.root, Struct.assign(A_CHANGED, README_CHANGED)),
      );

      assert.deepStrictEqual(note, Option.some('This Bash call changed a tracked file through a redirection: `src/a.ts`'));
    });
  });

  it.effect('says nothing after a call that removed the worktree it ran in, whatever changed in the main checkout around it', () => {
    return Effect.gen(function* () {
      const project = yield* editsProject();
      const worktree = yield* worktreeOf(project);
      const removal = git(project.root, ['worktree', 'remove', worktree]);

      const note = yield* noteAfter(
        project,
        {
          command: `node check.mjs; cd ${project.root} && git worktree remove ${worktree}`,
          from: worktree,
          to: project.root,
        },
        Effect.andThen(removal, writeFiles(project.root, A_CHANGED)),
      );

      assert.deepStrictEqual(note, Option.none());
    });
  });

  it.effect("judges the session's checkout where a call runs in no repository or in another one", () => {
    return Effect.gen(function* () {
      const project = yield* editsProject();
      const command = `sed -i "" s/1/2/ ${project.root}/src/a.ts`;
      const outside = yield* temporaryDirectory();
      const other = yield* temporaryDirectory(README_CHANGED);

      yield* git(other, ['init', '--quiet']);

      const fromOutside = yield* noteAfter(project, callIn(outside, command), writeFiles(project.root, A_CHANGED));

      const fromOther = yield* noteAfter(
        project,
        callIn(other, command),
        writeFiles(project.root, {
          'src/a.ts': 'export const a = 3;\n',
        }),
      );

      assert.deepStrictEqual([fromOutside, fromOther], [NAMES_A, NAMES_A]);
    });
  });
});
