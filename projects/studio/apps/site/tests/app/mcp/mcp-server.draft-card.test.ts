import { assert, describe, it } from '@effect/vitest';
import { png } from '@microeinhundert/test-kit/features/images/lib/png-images.ts';
import { answerAlways } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, Function, Number, Schema, Tuple } from 'effect';
import type { McpSchema } from 'effect/ai';

import { DraftCardMetaSchema } from '#src/features/drafts/model/draft-card.ts';
import { MAX_THUMBNAIL_SIDE } from '#src/features/drafts/model/reference-preview.ts';
import { imageFile } from '#tests/helpers/draft-inputs.ts';
import { dimensionsOf } from '#tests/helpers/image-inspection.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { NOISY_PHOTO } from '#tests/helpers/noisy-photo.ts';
import { detailUnder, lastPage, recentSnapshots, snapshotToolStudio } from '#tests/helpers/snapshot-tools.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { summaryText } from '#tests/helpers/tool-content.ts';

/**
 * The tools that read a draft.
 */
const CARD_READERS: readonly {
  readonly tool: 'compose_draft_state' | 'compose_read';
}[] = [
  {
    tool: 'compose_draft_state',
  },
  {
    tool: 'compose_read',
  },
];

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

/**
 * The pixel size of each thumbnail a card carries, by role.
 */
const thumbnailSizes = (card: typeof DraftCardMetaSchema.Type.draftCard) => {
  return Effect.forEach(
    card.thumbnails,
    ({ data, role }) => {
      return Effect.succeed(Tuple.make(role, dimensionsOf(data)));
    },
    {
      concurrency: 1,
    },
  );
};

describe(
  'Draft card of the draft tools',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect('shows a new draft with no attachments, and keeps the card out of the content the model reads', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const result = yield* fixture.call('compose_create');
        const card = yield* cardOf(Effect.succeed(result));
        const text = yield* summaryText(result);

        assert.deepStrictEqual(card.attachments, {
          person: false,
          references: 0,
          scene: false,
        });

        assert.deepStrictEqual([card.thumbnails, card.choices], [[], []]);
        assert.notInclude(text, 'draftCard');
        assert.notProperty(result.structuredContent, 'draftCard');
      });
    });

    it.effect.each(CARD_READERS)('shows the scene and the person of a draft in $tool', ({ tool }) => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const draft = yield* fixture.draftWithImages;

        const card = yield* cardOf(
          fixture.call(tool, {
            draftId: draft.id,
          }),
        );

        assert.deepStrictEqual([card.attachments.scene, card.attachments.person], [true, true]);

        assert.sameMembers(
          Array.map(card.thumbnails, ({ role }) => {
            return role;
          }),
          ['scene', 'person'],
        );
      });
    });

    it.effect('shows the draft that an attachment just changed and what it needs next', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const draft = yield* fixture.tool('compose_create');

        const card = yield* cardOf(
          fixture.call('compose_attach_image', {
            draftId: draft.id,
            file: imageFile('scene'),
            role: 'scene',
          }),
        );

        assert.deepStrictEqual([card.attachments.scene, card.attachments.person], [true, false]);
      });
    });

    it.effect.each<{
      readonly shared: boolean;
      readonly tool: 'compose_draft_state' | 'compose_read' | 'compose_update';
    }>([
      {
        shared: true,
        tool: 'compose_read',
      },
      {
        shared: false,
        tool: 'compose_draft_state',
      },
      {
        shared: false,
        tool: 'compose_update',
      },
    ])('marks the thumbnails of the card of $tool as for the model: $shared', ({ shared, tool }) => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const draft = yield* fixture.draftWithImages;

        const card = yield* cardOf(
          fixture.call(tool, {
            draftId: draft.id,
          }),
        );

        assert.strictEqual(card.sharesThumbnails, shared);
      });
    });

    it.effect('marks the thumbnails of the card of compose_create as not for the model', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const card = yield* cardOf(fixture.call('compose_create'));

        assert.isFalse(card.sharesThumbnails);
      });
    });

    it.effect('marks the thumbnails of the card of compose_attach_image as for the model', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const draft = yield* fixture.tool('compose_create');

        const card = yield* cardOf(
          fixture.call('compose_attach_image', {
            draftId: draft.id,
            file: imageFile('scene'),
            role: 'scene',
          }),
        );

        assert.isTrue(card.sharesThumbnails);
      });
    });

    it.effect('marks the thumbnails of the card of compose_attach_image_url as for the model', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const draft = yield* fixture.tool('compose_create');

        answerAlways(fixture.fetch, Function.constant(Promise.resolve(new Response(png()))));

        const card = yield* cardOf(
          fixture.call('compose_attach_image_url', {
            draftId: draft.id,
            imageUrl: 'https://images.example.com/scene.png',
            role: 'scene',
          }),
        );

        assert.isTrue(card.sharesThumbnails);
      });
    });

    it.effect('keeps the thumbnail of a large reference within the thumbnail bound', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        fixture.replaceImage('scene', NOISY_PHOTO);
        const draft = yield* fixture.draftWithImages;

        const card = yield* cardOf(
          fixture.call('compose_draft_state', {
            draftId: draft.id,
          }),
        );

        const sizes = yield* thumbnailSizes(card);

        assert.lengthOf(sizes, 2);

        assert.isTrue(
          Array.every(sizes, ([, [width, height]]) => {
            return Number.max(width, height) <= MAX_THUMBNAIL_SIDE;
          }),
        );
      });
    });

    it.effect('answers the draft of another user without a card', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const draft = yield* fixture.draftWithImages;

        const result = yield* fixture.call(
          'compose_draft_state',
          {
            draftId: draft.id,
          },
          'bob',
        );

        assert.isTrue(result.isError);
        assert.isFalse(Schema.is(DraftCardMetaSchema)(result._meta));
      });
    });

    it.live('shows the credit and the share-alike warning of a snapshot scene', () => {
      return Effect.gen(function* () {
        const candidates = yield* recentSnapshots(['cc-by-sa']);

        const fixture = yield* snapshotToolStudio({
          details: [detailUnder(1, 'cc-by-sa')],
          search: () => {
            return lastPage(candidates);
          },
        });

        const draft = yield* fixture.tool('compose_create');

        const card = yield* cardOf(
          fixture.call('compose_attach_snapshot', {
            draftId: draft.id,
            snapshotId: 'commons:1',
          }),
        );

        assert.isTrue(card.attachments.scene);
        assert.isTrue(card.sharesThumbnails);
        assert.include(card.sceneCredit?.warning, 'share-alike');
      });
    });
  },
);
