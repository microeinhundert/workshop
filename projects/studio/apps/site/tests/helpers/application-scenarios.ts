import { firstOf } from '@microeinhundert/test-kit';
import { Array, Effect, Option, Predicate, Struct, Tuple } from 'effect';

import { type Studio, StudioService } from '#src/app/lib/studio-service.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { WALK_THROUGH_ANSWERS } from '#tests/helpers/composition-answers.ts';
import { CAPTION, layout } from '#tests/helpers/draft-inputs.ts';
import { checkGeneration } from '#tests/helpers/generation-checks.ts';

/**
 * Creates a draft with both references and a layout, ready to generate.
 */
export const prepared = Effect.gen(function* () {
  const studio = yield* StudioService;
  const draft = yield* studio.create();

  yield* Effect.forEach(
    Tuple.make('scene', 'person'),
    (role) => {
      return studio.attachImage({
        draftId: draft.id,
        file: {},
        purpose: '',
        role,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  yield* studio.update({
    answers: WALK_THROUGH_ANSWERS,
    boxes: layout(),
    draftId: draft.id,
    prompt: CAPTION,
  });

  return {
    app: studio,
    draft,
    ref: generationRef(draft.id, 'request-1'),
  };
});

/**
 * Prepares a draft and submits its first generation, which the provider accepts as pending.
 */
export const submitted = Effect.gen(function* () {
  const setup = yield* prepared;
  yield* setup.app.generate(setup.ref);

  return setup;
});

/**
 * Prepares a draft and polls its first generation to a stored result.
 */
export const completed = Effect.gen(function* () {
  const setup = yield* submitted;
  yield* checkGeneration(setup.app, setup.ref);

  return setup;
});

/**
 * Prepares a draft and starts a generation group of the given size, submitting its first slice of members.
 */
export const startedGroup = Effect.fn('startedGroup')(function* (count: number) {
  const setup = yield* prepared;
  const ref = generationRef(setup.draft.id, 'group-request');

  const group = yield* setup.app.submitGroup({
    ...ref,
    count,
  });

  return {
    ...setup,
    group,
    ref,
  };
});

/**
 * Prepares a draft and requests a group of the given size from it, returning the group's reference.
 */
export const requestedGroup = Effect.fnUntraced(function* (count: number) {
  const { app, ref } = yield* prepared;
  yield* app.submitGroup({
    ...ref,
    count,
  });

  return ref;
});

/**
 * The reference of the group member at the given position, starting at zero; a missing member fails the test.
 */
export const memberRef = <Member>(
  group: {
    readonly items: readonly Member[];
  },
  index: number,
) => {
  return Effect.fromOption(Array.get(group.items, index));
};

/**
 * The cover member of the first group in the listing, read from the group's saved summary without touching its
 * members.
 */
export const listedCover = Effect.fn('listedCover')(function* (app: Studio) {
  const { generations } = yield* app.listGenerations({});

  const group = Array.findFirst(generations, (card) => {
    if (!Predicate.hasProperty(card, 'coverRequestId')) {
      return Option.none();
    }

    return Option.some(card);
  });

  return Option.flatMap(group, Struct.get('coverRequestId'));
});

/**
 * The card of the group the library lists, read from the group's saved summary without touching its members; the
 * listing holds that one card and nothing else, which the helper asserts by dying when it holds more.
 */
export const onlyListedGroup = Effect.fn('onlyListedGroup')(function* (app: Studio) {
  const { generations } = yield* app.listGenerations({});
  const card = yield* firstOf(generations);

  if (generations.length > 1) {
    return yield* Effect.die(`The library lists ${generations.length} cards, not one group`);
  }

  return card;
});
