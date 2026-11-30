import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';

import { ReferencePreviews } from '#src/features/drafts/model/reference-preview.ts';
import { MAX_INSPECTION_BYTES } from '#src/features/results/model/inspection-image.ts';
import type { ImageBytes } from '#src/shared/model/images.ts';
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
          return Effect.succeed(image);
        },
      }),
    ),
  );
};

describe('Limits of snapshot previews', () => {
  it.live('refuses a preview larger than one tool answer may carry, without delivering it', () => {
    return Effect.gen(function* () {
      const fixture = yield* rendering({
        data: new Uint8Array(MAX_INSPECTION_BYTES + 1),
        mime: 'image/jpeg',
      });

      const failure = yield* fixture.toolError('snapshot_inspect', {
        ids: ['commons:1'],
      });

      assert.include(failure.message, 'The snapshot preview could not be prepared');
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

      assert.include(failure.message, 'The snapshot preview could not be prepared');
    });
  });
});
