import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';

import { ReferencePreviews } from '#src/features/drafts/model/reference-preview.ts';
import { MAX_SNAPSHOT_PREVIEW_BYTES } from '#src/features/snapshots/model/snapshot-preview-bytes.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
import { type StudioFailure, ValidationError } from '#src/shared/model/studio-failures.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { detailUnder, lastPage, snapshotToolStudio } from '#tests/helpers/snapshot-tools.ts';

/**
 * A fixture whose preview renderer delivers the given image whatever it is asked to render.
 */
const rendering = (image: ImageBytes) => {
  return snapshotToolStudio(
    {
      details: [detailUnder(1, 'cc-by')],
      search: () => {
        return lastPage([]);
      },
    },
    Layer.succeed(
      ReferencePreviews,
      ReferencePreviews.of({
        render: () => {
          return Effect.succeedSome(image);
        },
      }),
    ),
  );
};

/**
 * A fixture whose preview renderer fails the given way whatever it is asked to render.
 */
const failingToRender = (render: () => Effect.Effect<ImageBytes, StudioFailure>) => {
  return snapshotToolStudio(
    {
      details: [detailUnder(1, 'cc-by')],
      search: () => {
        return lastPage([]);
      },
    },
    Layer.succeed(
      ReferencePreviews,
      ReferencePreviews.of({
        render: () => {
          return Effect.asSome(render());
        },
      }),
    ),
  );
};

describe(
  'Limits of snapshot previews',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.live('refuses a preview larger than its share of one tool answer, without delivering it', () => {
      return Effect.gen(function* () {
        const fixture = yield* rendering({
          data: new Uint8Array(MAX_SNAPSHOT_PREVIEW_BYTES + 1),
          mime: 'image/jpeg',
        });

        const failure = yield* fixture.toolError('snapshot_inspect', {
          ids: ['commons:1'],
        });

        assert.include(failure.message, 'The preview of snapshot commons:1 could not be prepared');
      });
    });

    it.live('holds each preview to its share of one answer, so the previews together stay within the limit', () => {
      return Effect.gen(function* () {
        const share = MAX_SNAPSHOT_PREVIEW_BYTES / 2;

        const fixture = yield* rendering({
          data: new Uint8Array(share + 1),
          mime: 'image/jpeg',
        });

        const alone = yield* fixture.tool('snapshot_inspect', {
          ids: ['commons:1'],
        });

        const shared = yield* fixture.toolError('snapshot_inspect', {
          ids: ['commons:1', 'commons:2'],
        });

        assert.lengthOf(alone.previews, 1);
        assert.include(shared.message, 'could not be prepared');
      });
    });

    it.live('names the snapshot when the preview cannot be scaled, and not the draft the renderer talks about', () => {
      return Effect.gen(function* () {
        const fixture = yield* failingToRender(() => {
          return Effect.fail(
            ValidationError.make({
              message: 'Use a valid JPEG or PNG image for the draft',
            }),
          );
        });

        const failure = yield* fixture.toolError('snapshot_inspect', {
          ids: ['commons:1'],
        });

        assert.include(failure.message, 'snapshot commons:1');
        assert.notInclude(failure.message, 'draft');
      });
    });

    it.live('refuses a preview in a format a host does not show', () => {
      return Effect.gen(function* () {
        const fixture = yield* rendering({
          data: new Uint8Array(8),
          mime: 'image/tiff',
        });

        const failure = yield* fixture.toolError('snapshot_inspect', {
          ids: ['commons:1'],
        });

        assert.include(failure.message, 'The preview of snapshot commons:1 could not be prepared');
      });
    });
  },
);
