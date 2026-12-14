import { assert, describe, it } from '@effect/vitest';
import { firstOf } from '@microeinhundert/test-kit';
import { Array, Effect, Layer, Schema, String } from 'effect';
import type { McpSchema } from 'effect/ai';
import { Base64 } from 'effect/encoding';

import { DraftCardMetaSchema } from '#src/features/drafts/model/draft-card.ts';
import { ReferencePreviews } from '#src/features/drafts/model/reference-preview.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { prepared } from '#tests/helpers/reference-scenarios.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { summaryText } from '#tests/helpers/tool-content.ts';

/**
 * The draft card of a tool result, decoded from its `_meta`.
 */
const cardOf = (result: McpSchema.CallToolResult) => {
  return Effect.map(Schema.decodeUnknownEffect(DraftCardMetaSchema)(result._meta), ({ draftCard }) => {
    return draftCard;
  });
};

/**
 * Writes a value as JSON text.
 */
const encodeJsonText = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * A preview renderer that crashes, as a codec bug would.
 */
const crashingPreviews = Layer.succeed(
  ReferencePreviews,
  ReferencePreviews.of({
    render: () => {
      return Effect.die(new TypeError('codec crashed'));
    },
  }),
);

describe(
  'Draft card of the edits and of failing thumbnails',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.effect('shows the draft that compose_update saved, keeping the card out of its content', () => {
      return Effect.gen(function* () {
        const { draft, fixture } = yield* prepared;

        yield* fixture.tool('compose_update', {
          draftId: draft.id,
          resolution: '4k',
        });

        const result = yield* fixture.call('compose_show_draft', {
          draftId: draft.id,
        });

        const card = yield* cardOf(result);
        const text = yield* summaryText(result);

        assert.deepStrictEqual([card.id, card.resolution, card.attachments.scene, card.attachments.person], [draft.id, '4k', true, true]);
        assert.notProperty(result.structuredContent, 'draftCard');
        assert.notInclude(text, 'draftCard');
      });
    });

    it.effect('shows the draft without the reference compose_remove_reference detached', () => {
      return Effect.gen(function* () {
        const { draft, fixture } = yield* prepared;

        yield* fixture.tool('compose_remove_reference', {
          draftId: draft.id,
          referenceKey: 'outfit',
        });

        const result = yield* fixture.call('compose_show_draft', {
          draftId: draft.id,
        });

        const card = yield* cardOf(result);

        assert.deepStrictEqual([card.id, card.attachments.references], [draft.id, 0]);
        assert.notProperty(result.structuredContent, 'draftCard');
      });
    });

    it.effect('keeps the base64 thumbnails of a draft with images out of the content and structured content', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio();
        const draft = yield* fixture.draftWithImages;

        const result = yield* fixture.call('compose_show_draft', {
          draftId: draft.id,
        });

        const card = yield* cardOf(result);
        const thumbnail = yield* firstOf(card.thumbnails);
        const encoded = Base64.encode(thumbnail.data);
        const structured = yield* encodeJsonText(result.structuredContent);
        const text = yield* summaryText(result);

        assert.lengthOf(card.thumbnails, 2);
        assert.notInclude(structured, encoded);
        assert.notInclude(text, encoded);
        assert.lengthOf(result.content, 1);
      });
    });

    it.effect('answers a read of a draft whose thumbnails crash, logging the failure and leaving them out', () => {
      return Effect.gen(function* () {
        const fixture = yield* studio({
          replacements: crashingPreviews,
        });

        const draft = yield* fixture.draftWithImages;

        const result = yield* fixture.call('compose_show_draft', {
          draftId: draft.id,
        });

        const card = yield* cardOf(result);
        const lines = yield* fixture.loggedLines('warn');

        assert.isNotTrue(result.isError ?? false);
        assert.deepStrictEqual([card.attachments.scene, card.attachments.person, card.thumbnails], [true, true, []]);
        assert.isTrue(Array.some(lines, String.includes('draft_thumbnail_unavailable')));
      });
    });
  },
);
