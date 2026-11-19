import { Array, Effect, Option, Struct } from 'effect';

import { CompositionService, type Studio } from '@/app/studio-service';

import { generationRef } from './addresses.ts';
import { CAPTION, layout } from './draft-inputs.ts';

/**
 * Creates a draft with both references and a layout, ready to generate.
 */
export const prepared = Effect.gen(function* () {
  const app = yield* CompositionService;
  const draft = yield* app.create();

  yield* Effect.forEach(
    ['scene', 'person'] as const,
    (role) => {
      return app.attachImage({ draft_id: draft.id, file: {}, purpose: '', reference_key: '', role });
    },
    { concurrency: 1, discard: true },
  );

  yield* app.update(draft.id, { boxes: layout(), prompt: CAPTION });

  return { app, draft, ref: generationRef(draft.id, 'request-1') };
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
  yield* setup.app.poll(setup.ref);

  return setup;
});

/**
 * Prepares a draft and starts a generation group of the given size, submitting its first slice of members.
 */
export const startedGroup = Effect.fn('startedGroup')(function* (count: number) {
  const setup = yield* prepared;
  const ref = generationRef(setup.draft.id, 'group-request');
  const group = yield* setup.app.submitGroup(ref, count);

  return { ...setup, group, ref };
});

/**
 * Prepares a draft and requests a group of the given size from it, returning the group's reference.
 */
export const requestedGroup = Effect.fnUntraced(function* (count: number) {
  const { app, ref } = yield* prepared;
  yield* app.submitGroup(ref, count);

  return ref;
});

/**
 * A generation group as the group submission answers it.
 */
export type Group = Effect.Success<ReturnType<Studio['submitGroup']>>;

/**
 * The reference of the group member at the given position, starting at zero; a missing member fails the test.
 */
export const memberRef = (group: Group, index: number) => {
  return Effect.fromOption(Array.get(group.items, index));
};

/**
 * The cover member of the first group in the gallery, read from the group's saved summary without touching its
 * members.
 */
export const listedCover = Effect.fn('listedCover')(function* (app: Studio) {
  const { generations } = yield* app.listGenerations();

  const group = Array.findFirst(generations, (card) => {
    if (!('cover_request_id' in card)) {
      return Option.none();
    }

    return Option.some(card);
  });

  return Option.flatMap(group, Struct.get('cover_request_id'));
});
