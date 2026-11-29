import { assert, describe, it } from '@effect/vitest';
import { createRequests, type FetchStub, respondWith } from '@studio/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@studio/test-kit/features/http/lib/http-client-stub.ts';
import { png } from '@studio/test-kit/features/images/lib/png-images.ts';
import { Effect } from 'effect';

import { ChatImageSource } from '#src/features/drafts/api/chat-image-source.ts';
import { CodecPermit } from '#src/shared/api/image-codec-permit.ts';
import { AttachmentError, AttachmentHttpFailure, AttachmentUrlRejected } from '#src/shared/model/attachment-errors.ts';

/**
 * Public web image URL the tests attach.
 */
const IMAGE_URL = 'https://images.example.com/photo.png';

/**
 * Response that redirects to the given location.
 */
const redirectTo = (location: string) => {
  return new Response(null, {
    headers: {
      location,
    },
    status: 302,
  });
};

/**
 * Downloads the given web image URL through the given `fetch` stub.
 */
const downloadWeb = Effect.fnUntraced(function* (fetch: FetchStub, imageUrl: string = IMAGE_URL) {
  const client = yield* stubClient(fetch.run);
  const permit = yield* CodecPermit.make;

  return yield* new ChatImageSource(client, permit).download({
    imageUrl,
  });
});

describe('Web image source', () => {
  it.effect('downloads a public image and stores it as an upright JPEG', () => {
    return Effect.gen(function* () {
      const download = yield* downloadWeb(
        respondWith(() => {
          return new Response(png());
        }),
      );

      assert.strictEqual(download.mime, 'image/jpeg');
    });
  });

  it.effect('rejects a private address before making a network request', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return new Response(png());
      });

      const failure = yield* Effect.flip(downloadWeb(fetch, 'https://169.254.169.254/latest/meta-data'));

      assert.instanceOf(failure, AttachmentError);
      assert.deepStrictEqual(
        failure.reason,
        AttachmentUrlRejected.make({
          host: '169.254.169.254',
          rejection: 'ip_address_host',
        }),
      );
      assert.lengthOf(createRequests(fetch)(''), 0);
    });
  });

  it.effect('follows a redirect to another public host', () => {
    return Effect.gen(function* () {
      const fetch = respondWith((url) => {
        if (url === IMAGE_URL) {
          return redirectTo('https://cdn.example.net/photo.png');
        }

        return new Response(png());
      });

      const download = yield* downloadWeb(fetch);

      assert.strictEqual(download.mime, 'image/jpeg');
      assert.lengthOf(createRequests(fetch)('cdn.example.net'), 1);
    });
  });

  it.effect('refuses a redirect to a private host without requesting it', () => {
    return Effect.gen(function* () {
      const fetch = respondWith(() => {
        return redirectTo('https://localhost/admin');
      });

      const failure = yield* Effect.flip(downloadWeb(fetch));

      assert.instanceOf(failure, AttachmentError);
      assert.deepStrictEqual(
        failure.reason,
        AttachmentUrlRejected.make({
          host: 'localhost',
          rejection: 'non_public_host',
        }),
      );
      assert.lengthOf(createRequests(fetch)(''), 1);
    });
  });

  it.effect('stops after three redirects with the redirect status', () => {
    return Effect.gen(function* () {
      const fetch = respondWith((url) => {
        return redirectTo(`${url}/next`);
      });

      const failure = yield* Effect.flip(downloadWeb(fetch));

      assert.instanceOf(failure, AttachmentError);
      assert.deepStrictEqual(
        failure.reason,
        AttachmentHttpFailure.make({
          isRetryable: false,
          status: 302,
        }),
      );
      assert.lengthOf(createRequests(fetch)(''), 4);
    });
  });
});
