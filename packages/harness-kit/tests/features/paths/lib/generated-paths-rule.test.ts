import { assert, layer } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Array, Effect, Option } from 'effect';

import { HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { HookPolicyList } from '#src/features/hook/model/hook-policies.ts';
import { answerTo, bashIn, editIn, projectPolicies, protectedProject, refusals } from '#tests/helpers/protected-project.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';

/**
 * A configuration with two generated mirrors: the rules mirror, generated wherever it is, and `docs/decisions`, which
 * is the generated mirror only where its `.pulled` stamp proves it.
 */
const MIRROR_CONFIG = {
  policies: [
    {
      id: 'decision-mirrors',
      options: {
        mirrors: [
          {
            hint: 'Edit the record at its source: {source}',
            path: '.claude/rules/harness/decisions',
          },
          {
            hint: 'Edit the record at its source: {source}',
            path: 'docs/decisions',
            stamp: '.pulled',
          },
        ],
      },
      use: 'generated-paths',
    },
  ],
};

/**
 * A mirrored record whose front matter names its source page.
 */
const MIRRORED_RECORD = unindent`
  ---
  title: Use one queue
  source: https://wiki.example.com/pages/42
  ---

  # Use one queue
`;

/**
 * A project with a mirrored record in the rules mirror and one in the stamped `docs/decisions`.
 */
const mirroredProject = protectedProject(MIRROR_CONFIG, {
  '.claude/rules/harness/decisions/0001-queue.md': MIRRORED_RECORD,
  'docs/decisions/0001-queue.md': MIRRORED_RECORD,
  'docs/decisions/.pulled': '',
});

/**
 * What the Policies answer a harmless Bash command at the given folder.
 */
const bashAnswer = (list: HookPolicyList, root: string) => {
  return answerTo(list, bashIn(root, 'touch notes.txt'));
};

layer(SESSION_STATE_LAYER)('generated-paths', (it) => {
  it.effect('refuses an edit of a file inside a mirror by its absolute path, naming the mirror', () => {
    return Effect.gen(function* () {
      const project = yield* mirroredProject;
      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, editIn(project.root, 'Edit', `${project.root}/.claude/rules/harness/decisions/0001-queue.md`));

      assert.include(answer, `the Edit tool would write ${project.root}/.claude/rules/harness/decisions/0001-queue.md, inside the generated mirror .claude/rules/harness/decisions/, which is generated from its source and never edited by hand.`);
    });
  });

  it.effect('names the source page from the file front matter in the fix', () => {
    return Effect.gen(function* () {
      const project = yield* mirroredProject;
      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, editIn(project.root, 'Edit', '.claude/rules/harness/decisions/0001-queue.md'));

      assert.include(answer, 'Fix: Edit the record at its source: https://wiki.example.com/pages/42');
    });
  });

  it.effect('refuses a new file inside a mirror, with a fix that points at the source line of the headers', () => {
    return Effect.gen(function* () {
      const project = yield* mirroredProject;
      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, editIn(project.root, 'Write', '.claude/rules/harness/decisions/0002-new.md'));

      assert.include(answer, 'Fix: Edit the record at its source instead: the header of each file in .claude/rules/harness/decisions/ names it in its `source:` line.');
    });
  });

  it.effect('points at the header line for a mirrored file without front matter', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(MIRROR_CONFIG, {
        '.claude/rules/harness/decisions/0003-plain.md': '# A record without front matter\n',
      });

      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, editIn(project.root, 'Edit', '.claude/rules/harness/decisions/0003-plain.md'));

      assert.include(answer, 'Fix: Edit the record at its source instead');
    });
  });

  it.effect('resolves a relative path against the call folder, and normalises a doubled slash and a dot segment', () => {
    return Effect.gen(function* () {
      const project = yield* mirroredProject;
      const list = yield* projectPolicies(project);

      const calls = [editIn(`${project.root}/.claude/rules`, 'Edit', 'harness/decisions/0001-queue.md'), editIn(project.root, 'Edit', `${project.root}/.claude//rules/./harness/decisions/0001-queue.md`)];

      const refused = yield* Effect.forEach(
        calls,
        (call) => {
          return Effect.map(answerTo(list, call), (answer) => {
            return answer !== 'allowed';
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(refused, [true, true]);
    });
  });

  it.effect('refuses a notebook path inside a mirror and a shell write into one', () => {
    return Effect.gen(function* () {
      const project = yield* mirroredProject;
      const list = yield* projectPolicies(project);

      const notebook = yield* answerTo(list, editIn(project.root, 'NotebookEdit', '.claude/rules/harness/decisions/notes.ipynb'));
      const shell = yield* refusals(list, project.root, ['echo x >> .claude/rules/harness/decisions/0001-queue.md', "sed -i 's/a/b/' docs/decisions/0001-queue.md"]);

      assert.notStrictEqual(notebook, 'allowed');
      assert.deepStrictEqual(shell, [true, true]);
    });
  });

  it.effect('lets a path outside the mirror, a folder that only shares its prefix and a look-alike segment through', () => {
    return Effect.gen(function* () {
      const project = yield* mirroredProject;
      const list = yield* projectPolicies(project);
      const files = ['README.md', '.claude/rules/harness/decisions-old/0001-queue.md', '.claude/rules/harness/decisionsx.md', 'other/.claude/rules/harness/decisions/0001.md'];

      const answers = yield* Effect.forEach(
        files,
        (file) => {
          return answerTo(list, editIn(project.root, 'Edit', file));
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(answers, Array.replicate('allowed', files.length));
    });
  });

  it.effect('refuses a path inside a stamped mirror, naming the page, and a new file there', () => {
    return Effect.gen(function* () {
      const project = yield* mirroredProject;
      const list = yield* projectPolicies(project);

      const existing = yield* answerTo(list, editIn(project.root, 'Edit', 'docs/decisions/0001-queue.md'));
      const created = yield* answerTo(list, editIn(project.root, 'Write', 'docs/decisions/0002-new.md'));

      assert.include(existing, 'Fix: Edit the record at its source: https://wiki.example.com/pages/42');
      assert.include(created, 'inside the generated mirror docs/decisions/');
    });
  });

  it.effect('lets a mirror folder without its stamp through, since it belongs to another repository', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(MIRROR_CONFIG, {
        'docs/decisions/0001-queue.md': MIRRORED_RECORD,
      });

      const list = yield* projectPolicies(project);

      const answer = yield* answerTo(list, editIn(project.root, 'Edit', 'docs/decisions/0001-queue.md'));

      assert.strictEqual(answer, 'allowed');
    });
  });

  it.effect('lets a call without a path through', () => {
    return Effect.gen(function* () {
      const project = yield* mirroredProject;
      const list = yield* projectPolicies(project);
      const call = editIn(project.root, 'Write', 'x');

      const answer = yield* answerTo(
        list,
        HookInputSchema.cases.PreToolUse.make({
          ...call,
          toolInput: {
            ...call.toolInput,
            filePath: Option.none(),
          },
        }),
      );

      assert.strictEqual(answer, 'allowed');
    });
  });

  it.effect('an extending configuration may add a mirror but not drop one or add a stamp to one', () => {
    return Effect.gen(function* () {
      const project = yield* protectedProject(
        {
          extend: 'central/harness.config.json',
          policies: [
            {
              id: 'decision-mirrors',
              options: {
                mirrors: [
                  {
                    path: '.claude/rules/harness/decisions',
                    stamp: '.pulled',
                  },
                ],
              },
              use: 'generated-paths',
            },
          ],
        },
        {
          'central/harness.config.json': MIRROR_CONFIG,
        },
      );

      const list = yield* projectPolicies(project);

      const answer = yield* bashAnswer(list, project.root);

      assert.include(answer, 'Policy decision-mirrors no longer guards the generated mirror docs/decisions');
      assert.include(answer, 'guards the generated mirror .claude/rules/harness/decisions only where its stamp .pulled is');
    });
  });
});
