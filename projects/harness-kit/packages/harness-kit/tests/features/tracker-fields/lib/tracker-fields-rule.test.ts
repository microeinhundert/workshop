import { assert, layer } from '@effect/vitest';
import { withEnvironment } from '@microeinhundert/test-kit';
import { Effect, Function, Option } from 'effect';

import { issueOf } from '#tests/helpers/hand-off-checks.ts';
import { SESSION_STATE_LAYER } from '#tests/helpers/session-state.ts';
import { complete, fieldsAnswer, fixesOf, refusal, update, withFields } from '#tests/helpers/tracker-fields-world.ts';

layer(SESSION_STATE_LAYER)('tracker-fields', (it) => {
  it.effect('a complete issue is silent', () => {
    return Effect.gen(function* () {
      const { decision } = yield* fieldsAnswer(update('HAP-1'), [complete('HAP-1')]);

      assert.strictEqual(decision._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('a missing estimate, owner or sprint gives one fix each; all three give three', () => {
    return Effect.gen(function* () {
      const noEstimate = yield* fieldsAnswer(update('HAP-1'), [
        withFields('HAP-1', {
          estimate: null,
        }),
      ]);

      const noOwner = yield* fieldsAnswer(update('HAP-2'), [
        complete('HAP-2', {
          assignee: Option.none(),
        }),
      ]);

      const noSprint = yield* fieldsAnswer(update('HAP-3'), [
        withFields('HAP-3', {
          sprint: [],
        }),
      ]);

      const none = yield* fieldsAnswer(update('HAP-4'), [
        withFields(
          'HAP-4',
          {
            estimate: null,
            sprint: null,
          },
          {
            assignee: Option.none(),
          },
        ),
      ]);

      assert.deepStrictEqual(
        [fixesOf(noEstimate.decision, 'HAP-1'), fixesOf(noOwner.decision, 'HAP-2'), fixesOf(noSprint.decision, 'HAP-3'), fixesOf(none.decision, 'HAP-4').length],
        [['  HAP-1: no estimate → set the estimate of HAP-1'], ['  HAP-2: no owner → assign HAP-2 to the person who works on it'], ['  HAP-3: no sprint → put HAP-3 into the active sprint Sprint 42 (42)'], 3],
      );
      assert.include(refusal(none.decision), 'The write landed, but the tracker is not true yet');
    }).pipe(withEnvironment({}));
  });

  it.effect('an issue only in a future or closed sprint still blocks', () => {
    return Effect.gen(function* () {
      const { decision } = yield* fieldsAnswer(update('HAP-1'), [
        withFields('HAP-1', {
          sprint: [
            {
              id: 40,
              name: 'Sprint 40',
              state: 'closed',
            },
            {
              id: 43,
              name: 'Sprint 43',
              state: 'future',
            },
          ],
        }),
      ]);

      assert.include(refusal(decision), 'HAP-1: no sprint');
    }).pipe(withEnvironment({}));
  });

  it.effect('a missing description blocks; a one-word body satisfies', () => {
    return Effect.gen(function* () {
      const empty = yield* fieldsAnswer(update('HAP-1'), [
        complete('HAP-1', {
          descriptionMd: '  ',
        }),
      ]);

      const oneWord = yield* fieldsAnswer(update('HAP-2'), [
        complete('HAP-2', {
          descriptionMd: 'Login',
        }),
      ]);

      assert.include(refusal(empty.decision), 'HAP-1: no description');
      assert.strictEqual(oneWord.decision._tag, 'Allow');
    }).pipe(withEnvironment({}));
  });

  it.effect('an epic or a sub-task without a body blocks, and neither is ever blocked for a sprint', () => {
    return Effect.gen(function* () {
      const epic = yield* fieldsAnswer(update('HAP-1'), [
        withFields(
          'HAP-1',
          {
            sprint: [],
          },
          {
            descriptionMd: '',
            type: Option.some({
              level: 1,
              name: 'Epic',
            }),
          },
        ),
      ]);

      const subtask = yield* fieldsAnswer(update('HAP-2'), [
        withFields(
          'HAP-2',
          {
            sprint: [],
          },
          {
            descriptionMd: '',
            type: Option.some({
              level: -1,
              name: 'Sub-task',
            }),
          },
        ),
      ]);

      assert.deepStrictEqual([fixesOf(epic.decision, 'HAP-1').length, fixesOf(subtask.decision, 'HAP-2').length], [1, 1]);
      assert.include(refusal(epic.decision), 'no description');
      assert.include(refusal(subtask.decision), 'no description');
    }).pipe(withEnvironment({}));
  });

  it.effect('a project with no open sprint gets the "no open sprint" line', () => {
    return Effect.gen(function* () {
      const { decision } = yield* fieldsAnswer(
        update('HAP-1'),
        [
          withFields('HAP-1', {
            sprint: [],
          }),
        ],
        {
          answers: {
            activeSprint: Function.constant(
              Effect.succeed({
                sprint: Option.none(),
              }),
            ),
          },
        },
      );

      assert.include(refusal(decision), 'HAP-1: no sprint → HAP has no open sprint: move HAP-1 back off the board');
    }).pipe(withEnvironment({}));
  });

  it.effect('sub-tasks, or children linked by parent, exempt the estimate; an ordinary issue with a child still needs a sprint', () => {
    return Effect.gen(function* () {
      const withSubtasks = yield* fieldsAnswer(update('HAP-1'), [
        withFields('HAP-1', {
          estimate: null,
          subtasks: ['HAP-9'],
        }),
      ]);

      const withChild = yield* fieldsAnswer(
        update('HAP-2'),
        [
          withFields('HAP-2', {
            estimate: null,
            sprint: [],
          }),
        ],
        {
          answers: {
            children: Function.constant(
              Effect.succeed({
                parents: ['HAP-2'],
              }),
            ),
          },
        },
      );

      assert.strictEqual(withSubtasks.decision._tag, 'Allow');
      assert.deepStrictEqual(fixesOf(withChild.decision, 'HAP-2'), ['  HAP-2: no sprint → put HAP-2 into the active sprint Sprint 42 (42)']);
    }).pipe(withEnvironment({}));
  });

  it.effect('issues not started or done are never checked, and the check reads the status category, never a status name', () => {
    return Effect.gen(function* () {
      const bare = {
        assignee: Option.none(),
        descriptionMd: '',
      };

      const todo = yield* fieldsAnswer(update('HAP-1'), [
        issueOf('HAP-1', {
          ...bare,
          status: {
            category: 'to_do',
            name: 'In Progress',
          },
        }),
      ]);

      const done = yield* fieldsAnswer(update('HAP-2'), [
        issueOf('HAP-2', {
          ...bare,
          status: {
            category: 'done',
            name: 'Shipped',
          },
        }),
      ]);

      const odd = yield* fieldsAnswer(update('HAP-3'), [
        issueOf('HAP-3', {
          ...bare,
          status: {
            category: 'in_progress',
            name: 'Backlog',
          },
        }),
      ]);

      assert.deepStrictEqual([todo.decision._tag, done.decision._tag, odd.decision._tag], ['Allow', 'Allow', 'Deny']);
    }).pipe(withEnvironment({}));
  });
});
