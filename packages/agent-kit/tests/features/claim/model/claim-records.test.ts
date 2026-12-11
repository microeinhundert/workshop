import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array, Effect, Option, pipe, String } from 'effect';

import { claimBody, claimMarkerOf, type State, stateBody, stateOf } from '#src/features/claim/model/claim-records.ts';
import { timeOf } from '#tests/helpers/times.ts';

/**
 * A state with every field set, the brief holding the text that would close an HTML comment.
 */
const FULL_STATE: State = {
  branch: 'claude/task-1',
  brief: 'Close it with --> and <!-- again, \\u003e too\nover two lines',
  failures: [
    {
      at: timeOf('2026-01-01T10:00:00Z'),
      run: 'run-1',
      tried: 'a "quoted" --> attempt',
    },
  ],
  lastStep: 'wrote the test',
  nextStep: 'write the code',
  parked: false,
  pullRequest: 12,
  updatedAt: timeOf('2026-01-01T11:00:00Z'),
  updatedBy: 'run-1',
};

/**
 * A state of only the required fields.
 */
const PLAIN_STATE: State = {
  failures: [],
  parked: false,
  updatedAt: timeOf('2026-01-01T11:00:00Z'),
  updatedBy: 'run-1',
};

/**
 * The first line of a comment, which holds its marker.
 */
const firstLineOf = (body: string) => {
  return pipe(body, String.split('\n'), Array.headNonEmpty);
};

describe('The comments of the claim protocol', () => {
  describe('claim comments', () => {
    it.effect('start with the marker, then say in words who claimed for how long', () => {
      return Effect.gen(function* () {
        const body = yield* claimBody({
          run: 'run-1',
          ttlMinutes: 120,
        });

        assert.strictEqual(body, '<!-- agent-kit:claim {"run":"run-1","ttlMinutes":120} -->\nClaimed by run `run-1` for 120 minutes.');
      });
    });

    it.effect('read back what they wrote', () => {
      return Effect.gen(function* () {
        const body = yield* claimBody({
          run: 'run-1',
          ttlMinutes: 30,
        });

        assertSome(claimMarkerOf(body), {
          run: 'run-1',
          ttlMinutes: 30,
        });
      });
    });

    it.effect('carry the attempt that posted them in the marker, and read older markers without one', () => {
      return Effect.gen(function* () {
        const body = yield* claimBody({
          attempt: 'abc-123',
          run: 'run-1',
          ttlMinutes: 30,
        });

        assert.strictEqual(firstLineOf(body), '<!-- agent-kit:claim {"attempt":"abc-123","run":"run-1","ttlMinutes":30} -->');
        assertSome(claimMarkerOf(body), {
          attempt: 'abc-123',
          run: 'run-1',
          ttlMinutes: 30,
        });
        assertSome(claimMarkerOf('<!-- agent-kit:claim {"run":"run-1","ttlMinutes":30} -->'), {
          run: 'run-1',
          ttlMinutes: 30,
        });
      });
    });

    it.effect('keep a run id that holds the text that closes an HTML comment inside the comment', () => {
      return Effect.gen(function* () {
        const body = yield* claimBody({
          run: 'a --> b',
          ttlMinutes: 30,
        });

        assert.notInclude(firstLineOf(body), 'a -->');
        assertSome(claimMarkerOf(body), {
          run: 'a --> b',
          ttlMinutes: 30,
        });
      });
    });

    it('are not claims where the marker is missing, is not on the first line, or does not decode', () => {
      const outcomes = [
        claimMarkerOf('Claimed by run `x`'),
        claimMarkerOf('text\n<!-- agent-kit:claim {"run":"x","ttlMinutes":30} -->'),
        claimMarkerOf('<!-- agent-kit:claim {"run":"x"} -->'),
        claimMarkerOf('<!-- agent-kit:claim {"run":"","ttlMinutes":30} -->'),
        claimMarkerOf('<!-- agent-kit:claim {"run":"x","ttlMinutes":4} -->'),
        claimMarkerOf('<!-- agent-kit:claim {"run":"x","ttlMinutes":721} -->'),
        claimMarkerOf('<!-- agent-kit:claim not json -->'),
        claimMarkerOf('<!-- agent-kit:state {"run":"x","ttlMinutes":30} -->'),
      ];

      assert.deepStrictEqual(
        outcomes,
        Array.makeBy(8, () => {
          return Option.none();
        }),
      );
    });
  });

  describe('state comments', () => {
    it.effect('round trip a full state, a brief that closes an HTML comment included', () => {
      return Effect.gen(function* () {
        const body = yield* stateBody(FULL_STATE);

        assert.notInclude(String.slice(firstLineOf(body), 0, -4), '-->');
        assertSome(stateOf(body), FULL_STATE);
      });
    });

    it.effect('round trip a state of only the required fields', () => {
      return Effect.gen(function* () {
        const body = yield* stateBody(PLAIN_STATE);

        assertSome(stateOf(body), PLAIN_STATE);
      });
    });

    it.effect('render the state for a reader below the marker, with the failures listed', () => {
      return Effect.gen(function* () {
        const body = yield* stateBody(FULL_STATE);

        assert.include(body, '- Branch: `claude/task-1`');
        assert.include(body, '- Pull request: #12');
        assert.include(body, '- Last step: wrote the test');
        assert.include(body, '- Next step: write the code');
        assert.include(body, 'Failures');
        assert.include(body, 'a "quoted" --> attempt');
      });
    });

    it.effect('keep a line break and the start of an HTML comment in any text out of the readable lines that would swallow the rest', () => {
      return Effect.gen(function* () {
        const state = {
          ...PLAIN_STATE,
          branch: 'a\nb <!-- c',
          brief: 'one\n<!-- two',
          failures: [
            {
              at: PLAIN_STATE.updatedAt,
              run: 'run-a',
              tried: 'x\ny <!-- z',
            },
          ],
          lastStep: 'last\nstep <!-- l',
          nextStep: 'next\nstep <!-- n',
        };

        const body = yield* stateBody(state);

        const readable = pipe(body, String.split('\n'), Array.drop(1));

        assert.isFalse(Array.some(readable, String.includes('<!--')));
        assert.include(body, '- Branch: `a b &lt;!-- c`');
        assert.include(body, '- Last step: last step &lt;!-- l');
        assert.include(body, '- Next step: next step &lt;!-- n');
        assert.include(body, '- Brief: one\n  &lt;!-- two');
        assert.include(body, 'x y &lt;!-- z');
        assertSome(stateOf(body), state);
      });
    });

    it.effect('leave the failures out of the rendering where there are none, and say where a state is parked', () => {
      return Effect.gen(function* () {
        const body = yield* stateBody({
          ...PLAIN_STATE,
          parked: true,
        });

        assert.notInclude(body, 'Failures');
        assert.include(body, 'Parked');
      });
    });

    it('are not states where the marker does not decode', () => {
      assertNone(stateOf('<!-- agent-kit:state {"parked":"yes"} -->'));
      assertNone(stateOf('<!-- agent-kit:claim {"failures":[],"parked":false,"updatedAt":"2026-01-01T11:00:00Z","updatedBy":"x"} -->'));
      assertNone(stateOf('nothing'));
    });
  });
});
