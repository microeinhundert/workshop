import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';
import type { McpSchema } from 'effect/ai';

import { DraftCardMetaSchema } from '#src/features/drafts/model/draft-card.ts';
import { GENERATION_MODE_OPTIONS } from '#src/features/drafts/model/generation-mode.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * The draft card of the tool result a call answers, decoded from its `_meta`.
 */
const cardOf = (call: Effect.Effect<McpSchema.CallToolResult, Schema.SchemaError>) => {
  return Effect.flatMap(call, (result) => {
    return Effect.map(Schema.decodeUnknownEffect(DraftCardMetaSchema)(result._meta), ({ draftCard }) => {
      return draftCard;
    });
  });
};

describe(
  'Draft card generation modes',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect('offers both generation modes on the card of a draft with its scene and person', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const draft = yield* fixture.draftWithImages;

        const card = yield* cardOf(
          fixture.call('compose_show_draft', {
            draftId: draft.id,
          }),
        );

        assert.deepStrictEqual(card.modes, GENERATION_MODE_OPTIONS);
      });
    });

    it.effect('lets the scene and person pictures of a draft awaiting its mode replace their photos', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const draft = yield* fixture.draftWithImages;

        const card = yield* cardOf(
          fixture.call('compose_show_draft', {
            draftId: draft.id,
          }),
        );

        assert.deepStrictEqual(card.photos, ['scene', 'person']);
      });
    });

    it.effect('accepts the mode the card offers and offers none on the card of the saved draft', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const draft = yield* fixture.draftWithImages;

        const offered = yield* cardOf(
          fixture.call('compose_show_draft', {
            draftId: draft.id,
          }),
        );

        const mode = yield* Effect.fromOption(Array.head(offered.modes));

        const saved = yield* cardOf(
          fixture.call('compose_choose_mode', {
            answers: {
              generationMode: mode,
            },
            draftId: draft.id,
          }),
        );

        assert.lengthOf(saved.thumbnails, 2);
        assert.deepStrictEqual(saved.modes, []);
        assert.deepStrictEqual(saved.photos, []);
      });
    });

    it.effect('offers no mode on the card of a new draft', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const card = yield* cardOf(fixture.call('compose_create'));

        assert.deepStrictEqual(card.modes, []);
      });
    });
  },
);
