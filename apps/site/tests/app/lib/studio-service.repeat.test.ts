import { assert, layer } from '@effect/vitest';
import { firstOf } from '@studio/test-kit/shared/lib/first-of.ts';
import { recordedCalls } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Function, Option } from 'effect';

import { RequestIdSchema } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';
import { completed, memberRef, startedGroup } from '#tests/helpers/application-scenarios.ts';
import { expectSubmissions } from '#tests/helpers/provider-probes.ts';

/**
 * Request ID of the first repeat a test asks for.
 */
const REPEAT = RequestIdSchema.make('repeat-1');

/**
 * Each member of a group as `requestId: origin`, with the generation a repeat repeats.
 */
const lineup = (group: {
  readonly items: readonly {
    readonly origin?: string;
    readonly repeatOf?: string;
    readonly requestId: string;
  }[];
}) => {
  return Array.map(group.items, (item) => {
    const repeated = Option.match(Option.fromUndefinedOr(item.repeatOf), {
      onNone: Function.constant(''),
      onSome: (original) => {
        return ` of ${original}`;
      },
    });

    return `${item.requestId}: ${item.origin ?? 'alone'}${repeated}`;
  });
};

/**
 * Resolutions of every submission the provider received, in submission order.
 */
const submittedResolutions = ApplicationFixture.useSync((fixture) => {
  return Array.map(recordedCalls(fixture.generator.submit), ([submission]) => {
    return submission.resolution;
  });
});

layer(applicationLayer, {
  buildPerTest: true,
})('Repeating a generation', (it) => {
  it.effect('creates a group containing a standalone generation and its repeat', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const repeat = yield* app.repeat({
        ...ref,
        repeatRequestId: REPEAT,
      });

      const groupId = yield* Effect.fromNullishOr(repeat.groupId);
      const group = yield* app.groupStatus(generationRef(ref.draftId, groupId));
      assert.deepStrictEqual(lineup(group), [`${ref.requestId}: alone`, `${REPEAT}: repeat of ${ref.requestId}`]);
    });
  });

  it.effect('lists the group of two in place of the standalone generation', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      yield* app.repeat({
        ...ref,
        repeatRequestId: REPEAT,
      });

      const { generations } = yield* app.listGenerations({});
      const card = yield* firstOf(generations);
      assert.lengthOf(generations, 1);
      assert.deepInclude(card, {
        count: 2,
        kind: 'group',
      });
    });
  });

  it.effect('adds exactly one member to the group of a repeated group member', () => {
    return Effect.gen(function* () {
      const { app, group, ref } = yield* startedGroup(2);
      const member = yield* memberRef(group, 1);

      yield* app.repeat({
        ...member,
        repeatRequestId: REPEAT,
      });

      const grown = yield* app.groupStatus(ref);
      const { generations } = yield* app.listGenerations({});
      assert.deepStrictEqual(lineup(grown), [...lineup(group), `${REPEAT}: repeat of ${member.requestId}`]);
      assert.lengthOf(generations, 1);
    });
  });

  it.effect('reuses the repeat instead of paying twice when called again with the same request ID', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const first = yield* app.repeat({
        ...ref,
        repeatRequestId: REPEAT,
      });

      const again = yield* app.repeat({
        ...ref,
        repeatRequestId: REPEAT,
      });

      assert.deepStrictEqual(again.ref, first.ref);
      yield* expectSubmissions(2);
    });
  });

  it.effect('pays once for concurrent repeats with the same request ID', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const repeat = app.repeat({
        ...ref,
        repeatRequestId: REPEAT,
      });

      yield* Effect.all([repeat, repeat], {
        concurrency: 'unbounded',
      });

      yield* expectSubmissions(2);
    });
  });

  it.effect('puts concurrent repeats of a standalone generation into one group', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const repeats = yield* Effect.all(
        [
          app.repeat({
            ...ref,
            repeatRequestId: RequestIdSchema.make('repeat-a'),
          }),
          app.repeat({
            ...ref,
            repeatRequestId: RequestIdSchema.make('repeat-b'),
          }),
        ],
        {
          concurrency: 'unbounded',
        },
      );

      const { generations } = yield* app.listGenerations({});
      const card = yield* firstOf(generations);
      assert.lengthOf(generations, 1);
      assert.deepInclude(card, {
        count: 3,
        kind: 'group',
      });
      assert.strictEqual(repeats[0].groupId, repeats[1].groupId);
    });
  });

  it.effect('submits the saved input of the original, not later edits of its draft', () => {
    return Effect.gen(function* () {
      const { app, draft, ref } = yield* completed;
      yield* app.update({
        draftId: draft.id,
        resolution: '4k',
      });

      yield* app.repeat({
        ...ref,
        repeatRequestId: REPEAT,
      });

      const resolutions = yield* submittedResolutions;
      assert.deepStrictEqual(resolutions, ['2k', '2k']);
    });
  });

  it.effect('records the generation a repeat repeats', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const repeat = yield* app.repeat({
        ...ref,
        repeatRequestId: REPEAT,
      });

      assert.strictEqual(repeat.repeatOf, ref.requestId);
      assert.strictEqual(repeat.origin, 'repeat');
    });
  });

  it.effect('refuses to repeat a deleted generation without paying', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;
      yield* app.deleteGeneration(ref);

      const failure = yield* Effect.flip(
        app.repeat({
          ...ref,
          repeatRequestId: REPEAT,
        }),
      );

      assert.strictEqual(failure._tag, 'NotFoundError');
      yield* expectSubmissions(1);
    });
  });

  it.effect('refuses a repeat request ID under the prefix reserved for the images of a group request', () => {
    return Effect.gen(function* () {
      const { app, ref } = yield* completed;

      const failure = yield* Effect.flip(
        app.repeat({
          ...ref,
          repeatRequestId: RequestIdSchema.make('grp_repeat'),
        }),
      );

      assert.strictEqual(failure._tag, 'ValidationError');
      yield* expectSubmissions(1);
    });
  });
});
