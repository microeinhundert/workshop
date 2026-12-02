import { assert, describe, it } from '@effect/vitest';
import { forgetCalls, recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Effect, pipe, String, Struct } from 'effect';
import { McpSchema } from 'effect/ai';

import { CARD_THUMBNAIL } from '#src/features/drafts/model/reference-preview.ts';
import { prepared } from '#tests/helpers/reference-scenarios.ts';
import { blocksOf, summaryText } from '#tests/helpers/tool-content.ts';

describe('Image-free draft state', () => {
  it.effect('retains the reviewed draft and reference metadata, reading only the cached card thumbnails', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const read = yield* fixture.tool('compose_read', {
        draftId: draft.id,
      });

      forgetCalls(fixture.bucket.gets);
      forgetCalls(fixture.bucket.puts);
      forgetCalls(fixture.bucket.deletes);

      const state = yield* fixture.tool('compose_draft_state', {
        draftId: draft.id,
      });

      const submissions = yield* fixture.submissions;

      assert.deepStrictEqual(state, Struct.omit(read, ['imageContents', 'images']));
      const reads = recordedCalls(fixture.bucket.gets);

      assert.lengthOf(reads, 2);
      assert.isTrue(
        Array.every(reads, ([key]) => {
          return pipe(key, String.endsWith(`/${CARD_THUMBNAIL.key}`));
        }),
      );
      assert.isEmpty(recordedCalls(fixture.bucket.puts));
      assert.isEmpty(recordedCalls(fixture.bucket.deletes));
      assert.isEmpty(submissions);
    });
  });

  it.effect('returns no image blocks or byte fields through the final MCP result', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const response = yield* fixture.call('compose_draft_state', {
        draftId: draft.id,
      });

      const text = yield* summaryText(response);

      assert.isEmpty(blocksOf(response, McpSchema.ImageContent));
      assert.notInclude(text, '"imageContents"');
      assert.notInclude(text, '"data"');
      assert.notProperty(response.structuredContent, 'imageContents');
      assert.notProperty(response.structuredContent, 'images');
    });
  });

  it.effect('reads current saved changes without mutating them', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const saved = yield* fixture.tool('compose_update', {
        draftId: draft.id,
        resolution: '4k',
      });

      const state = yield* fixture.tool('compose_draft_state', {
        draftId: draft.id,
      });

      assert.deepStrictEqual(state, saved);
    });
  });

  it.effect.each([
    {
      caller: 'no one signed in',
      user: null,
    },
    {
      caller: 'another user',
      user: 'bob',
    },
  ])('rejects a caller who cannot access the draft: $caller', ({ user }) => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;

      const response = yield* fixture.call(
        'compose_draft_state',
        {
          draftId: draft.id,
        },
        user,
      );

      assert.isTrue(response.isError);
      assert.isUndefined(response.structuredContent);
      assert.isEmpty(blocksOf(response, McpSchema.ImageContent));
    });
  });
});
