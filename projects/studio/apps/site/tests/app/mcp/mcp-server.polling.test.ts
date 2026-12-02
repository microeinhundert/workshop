import { assert, describe, it } from '@effect/vitest';
import { Array, Clock, Effect, Layer, MutableRef, Option, pipe, Predicate, Schema, String, Struct } from 'effect';
import type { McpSchema } from 'effect/ai';

import type { WireRef } from '#tests/helpers/addresses.ts';
import { workerPollingClock } from '#tests/helpers/controlled-clock.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import { readyOutcome } from '#tests/helpers/tool-content.ts';
import { decodeToolSuccess } from '#tests/helpers/tool-success.ts';

/**
 * Message prefix of a poll whose arguments the tool's input schema refused.
 */
const INVALID_POLL = /^Invalid parameters for tool 'compose_poll'/u;

/**
 * The most bytes a pending poll may spend on the model's context: its text content and its structured content, the two
 * parts the model reads (`_meta` reaches the widget alone).
 */
const MAX_PENDING_POLL_BYTES = 1024;

/**
 * The size of a preview image the provider may attach to a running job, in characters of its encoding.
 */
const PROVIDER_PREVIEW_LENGTH = 12_000;

/**
 * Encodes a value as JSON text.
 */
const encodeJson = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * The bytes of a result that the model reads: its content blocks and its structured content.
 */
const modelVisibleBytes = (result: McpSchema.CallToolResult) => {
  return Effect.map(encodeJson([result.content, result.structuredContent]), (text) => {
    return new TextEncoder().encode(text).length;
  });
};

/**
 * A test-owned polling clock whose sleeps advance its time instantly and are recorded, in milliseconds, in order.
 */
const recordingClock = () => {
  const elapsed = MutableRef.make(0);
  const sleeps = MutableRef.make<readonly number[]>([]);

  const clock = {
    now: () => {
      return MutableRef.get(elapsed);
    },
    sleep: (ms: number) => {
      return Effect.sync(() => {
        MutableRef.update(sleeps, Array.append(ms));
        MutableRef.update(elapsed, (time) => {
          return time + ms;
        });
      });
    },
  };

  return {
    clock,
    sleeps,
  };
};

/**
 * A submitted generation on a Studio fixture driven by a recording polling clock.
 */
const submittedOnClock = Effect.gen(function* () {
  const { clock, sleeps } = recordingClock();

  const fixture = yield* studio({
    replacements: Layer.succeed(Clock.Clock, workerPollingClock(clock)),
  });

  const { ref } = yield* fixture.submitted;

  return {
    fixture,
    ref,
    sleeps,
  };
});

/**
 * Polls a generation, waiting up to the given number of seconds for it to finish.
 */
const waitFor = (fixture: Studio, ref: WireRef, seconds: number) => {
  return fixture.tool('compose_poll', {
    ...ref,
    waitSeconds: seconds,
  });
};

describe('Generation polling tool contract', () => {
  it.effect('returns the detail-page URL once finished', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* submittedOnClock;
      MutableRef.set(fixture.state.ready, true);

      const outcome = yield* Effect.flatMap(waitFor(fixture, ref, 20), readyOutcome);

      assert.match(outcome.result.viewUrl, new RegExp(`/${ref.draftId}/${ref.requestId}$`, 'u'));
    });
  });

  it.effect('does not return prompt/input data on pending checks', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* submittedOnClock;

      const result = yield* fixture.call('compose_poll', ref);

      assert.isFalse(Predicate.hasProperty(result.structuredContent, 'input'));
    });
  });

  it.effect('answers a pending check with the generation’s ids and no absent error, message or progress', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* submittedOnClock;

      const result = yield* fixture.call('compose_poll', ref);

      const outcome = yield* decodeToolSuccess('compose_poll', result);
      assert.deepStrictEqual(Struct.pick(outcome, ['draftId', 'requestId', 'status']), {
        ...ref,
        status: 'Pending',
      });
      assert.deepStrictEqual(
        Array.map(['error', 'message', 'progress'], (key) => {
          return Predicate.hasProperty(result.structuredContent, key);
        }),
        [false, false, false],
      );
    });
  });

  it.effect('tells a client to stop polling a finished generation without a retry delay', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* submittedOnClock;
      MutableRef.set(fixture.state.ready, true);

      const outcome = yield* waitFor(fixture, ref, 20);

      assert.deepStrictEqual(outcome.polling, {
        continuePolling: false,
      });
    });
  });

  it.effect.each([
    {
      seconds: -1,
    },
    {
      seconds: 21,
    },
    {
      seconds: 0.5,
    },
    {
      seconds: '20',
    },
  ])('rejects invalid waitSeconds $seconds', ({ seconds }) => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* submittedOnClock;

      const failure = yield* fixture.toolError('compose_poll', {
        ...ref,
        waitSeconds: seconds,
      });

      assert.match(failure.message, INVALID_POLL);
    });
  });

  it.effect('rejects a generation address whose draft id is not an identifier', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* submittedOnClock;

      const failure = yield* fixture.toolError('compose_poll', {
        ...ref,
        draftId: '../other',
      });

      assert.match(failure.message, INVALID_POLL);
    });
  });

  it.effect('answers a pending poll within a kilobyte of model-visible text, whatever the provider attaches to the running job', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* submittedOnClock;
      MutableRef.set(fixture.state.pendingProgress, {
        preview: pipe('x', String.repeat(PROVIDER_PREVIEW_LENGTH)),
      });

      const result = yield* fixture.call('compose_poll', ref);

      const bytes = yield* modelVisibleBytes(result);
      assert.isBelow(bytes, MAX_PENDING_POLL_BYTES);
    });
  });

  it.effect('reports the progress fraction of a pending poll when the provider gives one', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* submittedOnClock;
      MutableRef.set(fixture.state.pendingProgress, 0.5);

      const outcome = yield* fixture.tool('compose_poll', ref);

      assert.deepStrictEqual(Predicate.hasProperty(outcome, 'progress') ? outcome.progress : undefined, Option.some(0.5));
    });
  });

  it.effect('checks once without waiting when waitSeconds is omitted', () => {
    return Effect.gen(function* () {
      const { fixture, ref, sleeps } = yield* submittedOnClock;

      yield* fixture.tool('compose_poll', ref);

      assert.deepStrictEqual(MutableRef.get(sleeps), []);
    });
  });
});
