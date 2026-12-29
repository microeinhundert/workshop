import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failing, printedBy, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit';
import { Array, Effect, Option, Ref, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { cleanMergedBranches } from '#src/features/branches/lib/branch-cleanup.ts';

/**
 * What `gh` answers, by what it is asked for.
 */
interface Answers {
  readonly branches: ProcessAnswer;
  readonly deletion: ProcessAnswer;
  readonly pulls: ProcessAnswer;
}

/**
 * What `gh` prints of a list: one entry a line.
 */
const listing = (...entries: readonly string[]) => {
  return printing(`${Array.join(entries, '\n')}\n`);
};

/**
 * A pull request that was closed without a merge, as the filter prints it.
 */
const REFUSED = '{"base":"main","commit":"a1","head":"refused","isMerged":false,"isOpen":false,"number":7}';

/**
 * A repository with a branch of each kind: merged, merged under a name with a folder and a `#`, merged and pushed
 * to since, merged and open again, merged with another pull request on top, merged elsewhere, refused, and just begun.
 */
const REPOSITORY: Answers = {
  branches: listing(
    '{"commit":"a1","name":"main"}',
    '{"commit":"a1","name":"done"}',
    '{"commit":"a1","name":"fix/issue#7"}',
    '{"commit":"b2","name":"pushed-again"}',
    '{"commit":"a1","name":"reopened"}',
    '{"commit":"a1","name":"base"}',
    '{"commit":"a1","name":"elsewhere"}',
    '{"commit":"a1","name":"refused"}',
    '{"commit":"a1","name":"begun"}',
  ),
  deletion: printing(''),
  pulls: listing(
    '{"base":"base","commit":"a1","head":"on-top","isMerged":false,"isOpen":true,"number":9}',
    '{"base":"main","commit":"a1","head":"reopened","isMerged":false,"isOpen":true,"number":8}',
    REFUSED,
    '{"base":"spec","commit":"a1","head":"elsewhere","isMerged":true,"isOpen":false,"number":6}',
    '{"base":"main","commit":"a1","head":"base","isMerged":true,"isOpen":false,"number":5}',
    '{"base":"main","commit":"a1","head":"reopened","isMerged":true,"isOpen":false,"number":4}',
    '{"base":"main","commit":"a1","head":"pushed-again","isMerged":true,"isOpen":false,"number":3}',
    '{"base":"main","commit":"a1","head":"fix/issue#7","isMerged":true,"isOpen":false,"number":2}',
    '{"base":"main","commit":"a1","head":"done","isMerged":true,"isOpen":false,"number":1}',
  ),
};

/**
 * What the program of a command line answers.
 */
const answerOf = ({ branches, deletion, pulls }: Answers) => {
  return (line: string) => {
    if (String.startsWith(line, 'git ')) {
      return printing('git@github.com:owner/name.git\n');
    }

    if (String.includes(line, 'DELETE')) {
      return deletion;
    }

    if (String.includes(line, 'branches?')) {
      return branches;
    }

    return pulls;
  };
};

/**
 * Runs the command on a repository that answers so: gives the lines it printed, how
 * it failed where it did, and the command lines that asked GitHub to delete something.
 */
const runOn = Effect.fnUntraced(function* (shouldDelete: boolean, answers: Partial<Answers> = {}) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  const spawner = scriptedSpawner(
    started,
    answerOf({
      ...REPOSITORY,
      ...answers,
    }),
  );

  const { logLines, value } = yield* cleanMergedBranches('.', shouldDelete).pipe(Effect.flip, Effect.option, Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), printedBy);
  const processes = yield* Ref.get(started);

  const lines = Array.map(processes, ({ line }) => {
    return line;
  });

  return {
    deletions: Array.filter(lines, String.includes('DELETE')),
    logLines,
    refusal: Option.map(value, ({ message }) => {
      return message;
    }),
  };
});

/**
 * What the command prints of the branches that something keeps.
 */
const KEPT = ['pushed-again (merged by #3): kept, it holds commits that were not merged', 'reopened (merged by #4): kept, pull request #8 is open on it', 'base (merged by #5): kept, pull request #9 is open on it'];

layer(NodeServices.layer)('cleanMergedBranches', (it) => {
  it.effect('lists the branches merged into main and why some stay, and deletes none unasked', () => {
    return Effect.gen(function* () {
      const { deletions, logLines, refusal } = yield* runOn(false);

      assert.deepStrictEqual(refusal, Option.none());
      assert.deepStrictEqual(logLines, ['done (merged by #1): can go', 'fix/issue#7 (merged by #2): can go', ...KEPT]);
      assert.deepStrictEqual(deletions, []);
    });
  });

  it.effect('deletes the merged branches that nothing keeps, and no other', () => {
    return Effect.gen(function* () {
      const { deletions, logLines, refusal } = yield* runOn(true);

      assert.deepStrictEqual(refusal, Option.none());
      assert.deepStrictEqual(logLines, ['done (merged by #1): deleted', 'fix/issue#7 (merged by #2): deleted', ...KEPT]);
      assert.deepStrictEqual(deletions, ['gh api --method DELETE repos/owner/name/git/refs/heads/done', 'gh api --method DELETE repos/owner/name/git/refs/heads/fix/issue%237']);
    });
  });

  it.effect('says so where no branch was merged', () => {
    return Effect.gen(function* () {
      const { logLines } = yield* runOn(true, {
        pulls: listing(REFUSED),
      });

      assert.deepStrictEqual(logLines, ['None of the 9 branches was merged into main.']);
    });
  });

  it.effect('deletes nothing where the pull requests cannot be read', () => {
    return Effect.gen(function* () {
      const { deletions, refusal } = yield* runOn(true, {
        pulls: failing('error connecting to api.github.com'),
      });

      assert.deepStrictEqual(refusal, Option.some('GitHub could not be read: gh failed with exit code 1.'));
      assert.deepStrictEqual(deletions, []);
    });
  });

  it.effect('fails with the name of a branch that GitHub does not delete, and does not say that it is gone', () => {
    return Effect.gen(function* () {
      const { logLines, refusal } = yield* runOn(true, {
        deletion: failing('HTTP 403'),
      });

      assert.deepStrictEqual(refusal, Option.some('GitHub did not delete the branch done: gh failed with exit code 1.'));
      assert.deepStrictEqual(logLines, []);
    });
  });
});
