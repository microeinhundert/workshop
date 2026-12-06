import { assert, describe, it } from '@effect/vitest';
import { createRequests } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { firstOf } from '@microeinhundert/test-kit/shared/lib/first-of.ts';
import { Array, Effect } from 'effect';
import { McpSchema } from 'effect/ai';

import { MAX_SNAPSHOT_PREVIEW_BYTES } from '#src/features/snapshots/model/snapshot-preview-bytes.ts';
import { metadataOf } from '#tests/helpers/image-inspection.ts';
import { IMAGE_WORK_TIMEOUT } from '#tests/helpers/image-work-timeout.ts';
import { detailUnder, LARGE_PREVIEW, lastPage, snapshotToolStudio } from '#tests/helpers/snapshot-tools.ts';
import { blocksOf, summaryText } from '#tests/helpers/tool-content.ts';

/**
 * A fixture whose provider holds the photographs commons:1 to commons:5 under CC BY, and commons:6 under CC BY-ND.
 */
const holdingPhotographs = snapshotToolStudio({
  details: [
    ...Array.map(Array.range(1, 5), (pageId) => {
      return detailUnder(pageId, 'cc-by');
    }),
    detailUnder(6, 'cc-by-nd'),
  ],
  search: () => {
    return lastPage([]);
  },
});

describe(
  'Snapshot previews',
  {
    timeout: IMAGE_WORK_TIMEOUT,
  },
  () => {
    it.live('delivers each preview as image content of at most 1280 pixels, fetched from the provider’s allowed host', () => {
      return Effect.gen(function* () {
        const fixture = yield* holdingPhotographs;

        const response = yield* fixture.call('snapshot_inspect', {
          ids: ['commons:1', 'commons:2'],
        });

        const images = blocksOf(response, McpSchema.ImageContent);

        const widths = yield* Effect.forEach(
          images,
          (image) => {
            return Effect.map(metadataOf(image.data), (metadata) => {
              return metadata.width;
            });
          },
          {
            concurrency: 1,
          },
        );

        assert.lengthOf(images, 2);
        assert.deepStrictEqual(widths, [1280, 1280]);
        assert.lengthOf(createRequests(fixture.fetch)('upload.wikimedia.org/wikipedia/commons/thumb/'), 2);
        assert.lengthOf(createRequests(fixture.fetch)('/commons/a/ab/Photo_'), 0);
      });
    });

    it.live('scales the preview whole, keeping its proportions', () => {
      return Effect.gen(function* () {
        const fixture = yield* holdingPhotographs;

        const response = yield* fixture.call('snapshot_inspect', {
          ids: ['commons:1'],
        });

        const image = yield* firstOf(blocksOf(response, McpSchema.ImageContent));
        const metadata = yield* metadataOf(image.data);

        assert.strictEqual(metadata.height, Math.round((1280 * LARGE_PREVIEW.height) / LARGE_PREVIEW.width));
        assert.isAtMost(image.data.length, MAX_SNAPSHOT_PREVIEW_BYTES);
      });
    });

    it.live('describes each preview in structured content without pixels, and keeps pixels out of the text summary', () => {
      return Effect.gen(function* () {
        const fixture = yield* holdingPhotographs;

        const response = yield* fixture.call('snapshot_inspect', {
          ids: ['commons:1'],
        });

        const inspected = yield* fixture.tool('snapshot_inspect', {
          ids: ['commons:1'],
        });

        const block = yield* firstOf(blocksOf(response, McpSchema.ImageContent));
        const preview = yield* firstOf(inspected.previews);
        const summary = yield* summaryText(response);

        assert.strictEqual(preview.id, 'commons:1');
        assert.strictEqual(preview.title, 'Photo 1');
        assert.deepStrictEqual(preview.original, {
          height: 3000,
          width: 4000,
        });
        assert.strictEqual(preview.size, block.data.length);
        assert.strictEqual(preview.mime, block.mimeType);
        assert.notInclude(summary, '"data"');
      });
    });

    it.live('previews up to 4 snapshot IDs in the order asked, each once', () => {
      return Effect.gen(function* () {
        const fixture = yield* holdingPhotographs;

        const inspected = yield* fixture.tool('snapshot_inspect', {
          ids: ['commons:4', 'commons:2', 'commons:4', 'commons:1'],
        });

        assert.deepStrictEqual(
          Array.map(inspected.previews, (preview) => {
            return preview.id;
          }),
          ['commons:4', 'commons:2', 'commons:1'],
        );
      });
    });

    it.live('refuses more than 4 snapshot IDs before fetching anything', () => {
      return Effect.gen(function* () {
        const fixture = yield* holdingPhotographs;

        const failure = yield* fixture.toolError('snapshot_inspect', {
          ids: ['commons:1', 'commons:2', 'commons:3', 'commons:4', 'commons:5'],
        });

        assert.include(failure.message, 'Inspect at most 4 snapshots at a time');
        assert.lengthOf(createRequests(fixture.fetch)('upload.wikimedia.org'), 0);
      });
    });

    it.live('refuses a call that names no snapshot', () => {
      return Effect.gen(function* () {
        const fixture = yield* holdingPhotographs;

        const failure = yield* fixture.toolError('snapshot_inspect', {
          ids: [],
        });

        assert.include(failure.message, 'length of at least 1');
      });
    });

    it.live('refuses a snapshot whose preview is on a host outside the allowlist, without requesting it', () => {
      return Effect.gen(function* () {
        const held = detailUnder(1, 'cc-by');

        const fixture = yield* snapshotToolStudio({
          details: [
            {
              ...held,
              preview: {
                ...held.preview,
                url: 'https://evil.example/preview.jpg',
              },
            },
          ],
          search: () => {
            return lastPage([]);
          },
        });

        const failure = yield* fixture.toolError('snapshot_inspect', {
          ids: ['commons:1'],
        });

        assert.include(failure.message, 'refused to fetch the file');
        assert.lengthOf(createRequests(fixture.fetch)('evil.example'), 0);
      });
    });

    it.live('refuses a snapshot whose licence no mode accepts, without fetching its preview', () => {
      return Effect.gen(function* () {
        const fixture = yield* holdingPhotographs;

        const failure = yield* fixture.toolError('snapshot_inspect', {
          ids: ['commons:6'],
        });

        assert.isNotEmpty(failure.message);
        assert.lengthOf(createRequests(fixture.fetch)('upload.wikimedia.org'), 0);
      });
    });

    it.live('fails a snapshot the provider does not hold as not found, naming its ID', () => {
      return Effect.gen(function* () {
        const fixture = yield* holdingPhotographs;

        const failure = yield* fixture.toolError('snapshot_inspect', {
          ids: ['commons:99'],
        });

        assert.include(failure.message, 'commons:99');
      });
    });
  },
);
