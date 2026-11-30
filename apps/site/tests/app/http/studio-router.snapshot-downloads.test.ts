import { assert, describe, it } from '@effect/vitest';
import { SnapshotManifestSchema } from '@studio/image-search/shared/model/snapshot-manifest.ts';
import { createRequests, type FetchStub } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { answerAlways } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Schema } from 'effect';

import { commonsDetailAnswer, ORIGINAL_ADDRESS } from '#tests/helpers/commons-detail-answer.ts';
import { responseBytes, responseText } from '#tests/helpers/response-bodies.ts';
import { originalBytes, sha256Hex } from '#tests/helpers/snapshot-file-source.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * The download of the original of Commons page 1, under the commercial licence mode every address defaults to.
 */
const ORIGINAL_PATH = '/snapshots/commons%3A1/original';

/**
 * The attribution manifest beside it.
 */
const ATTRIBUTION_PATH = '/snapshots/commons%3A1/attribution';

/**
 * What the network of the test serves: Commons answers with the file's detail, and the given original host answers with
 * the original's bytes.
 */
const serveCommons = (fetch: FetchStub, detail: string, original: Uint8Array) => {
  answerAlways(fetch, (input) => {
    const url = new Request(input).url;

    if (url.startsWith('https://commons.wikimedia.org/')) {
      return Promise.resolve(
        new Response(detail, {
          headers: {
            'content-type': 'application/json',
          },
        }),
      );
    }

    return Promise.resolve(
      new Response(original, {
        headers: {
          'content-type': 'image/jpeg',
        },
      }),
    );
  });
};

/**
 * The Commons answer of a file under CC BY-SA 4.0 whose original is on the upload host.
 */
const FREE_FILE = commonsDetailAnswer({
  licenceCode: 'cc-by-sa-4.0',
  licenceName: 'CC BY-SA 4.0',
  originalUrl: ORIGINAL_ADDRESS,
});

describe('Snapshot downloads', () => {
  it.effect('saves the original through the Worker byte for byte, as an attachment named after its title', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const source = originalBytes(200_000);
      serveCommons(fixture.fetch, FREE_FILE, source);

      const response = yield* fixture.get(ORIGINAL_PATH);
      const bytes = yield* responseBytes(response);

      assert.deepStrictEqual(
        [response.status, response.headers.get('content-type'), response.headers.get('content-disposition'), response.headers.get('x-content-type-options'), response.headers.get('cache-control')],
        [200, 'image/jpeg', 'attachment; filename="street-in-munich.jpg"', 'nosniff', 'private, no-store'],
      );
      assert.strictEqual(yield* sha256Hex(bytes), yield* sha256Hex(source));
    });
  });

  it.effect('exports the attribution manifest without credentials or EXIF serial numbers', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      serveCommons(fixture.fetch, FREE_FILE, originalBytes(10));

      const response = yield* fixture.get(ATTRIBUTION_PATH);
      const text = yield* responseText(response);
      const manifest = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(SnapshotManifestSchema))(text);

      assert.deepStrictEqual(
        [response.status, response.headers.get('content-disposition'), manifest.title, manifest.creator, manifest.licence.name, manifest.modified],
        [200, 'attachment; filename="street-in-munich-attribution.json"', 'Street in Munich', 'Ada Example', 'CC BY-SA 4.0', false],
      );
      assert.notInclude(text, '0123456789');
    });
  });

  it.effect('fails closed on unknown reuse rights without requesting the file, leaving the source page to the person', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      serveCommons(
        fixture.fetch,
        commonsDetailAnswer({
          licenceCode: 'custom',
          licenceName: 'Custom licence',
          originalUrl: ORIGINAL_ADDRESS,
        }),
        originalBytes(10),
      );

      const response = yield* fixture.get(ORIGINAL_PATH);

      assert.strictEqual(response.status, 403);
      assert.include(yield* responseText(response), 'source page stays available');
      assert.lengthOf(createRequests(fixture.fetch)('upload.wikimedia.org/wikipedia/commons/a/'), 0);
    });
  });

  it.effect('never turns an original off the allowed hosts into a smaller file', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      serveCommons(
        fixture.fetch,
        commonsDetailAnswer({
          licenceCode: 'cc-by-sa-4.0',
          licenceName: 'CC BY-SA 4.0',
          originalUrl: 'https://example.org/Street.jpg',
        }),
        originalBytes(10),
      );

      const response = yield* fixture.get(ORIGINAL_PATH);

      assert.strictEqual(response.status, 403);
      assert.lengthOf(createRequests(fixture.fetch)('upload.wikimedia.org'), 0);
    });
  });

  it.effect('serves the preview only when it is asked for as the preview variant', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      serveCommons(fixture.fetch, FREE_FILE, originalBytes(10));

      const response = yield* fixture.get(`${ORIGINAL_PATH}?variant=preview`);

      assert.deepStrictEqual([response.status, response.headers.get('content-disposition')], [200, 'attachment; filename="street-in-munich-preview.jpg"']);
    });
  });

  it.effect('refuses a redirect to a private address and never requests it', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      answerAlways(fixture.fetch, (input) => {
        const url = new Request(input).url;

        if (url.startsWith('https://commons.wikimedia.org/')) {
          return Promise.resolve(new Response(FREE_FILE));
        }

        return Promise.resolve(
          new Response(null, {
            headers: {
              location: 'https://169.254.169.254/latest/meta-data',
            },
            status: 302,
          }),
        );
      });

      const response = yield* fixture.get(ORIGINAL_PATH);

      assert.strictEqual(response.status, 403);
      assert.lengthOf(createRequests(fixture.fetch)('169.254.169.254'), 0);
    });
  });

  it.effect('answers a signed-out request with the sign-in failure', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get(ORIGINAL_PATH, {
        user: null,
      });

      assert.strictEqual(response.status, 401);
    });
  });

  it.effect('rejects an address that names no snapshot', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/snapshots/not-a-snapshot/original');

      assert.strictEqual(response.status, 400);
    });
  });
});
