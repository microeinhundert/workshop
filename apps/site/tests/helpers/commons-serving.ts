import type { FetchStub } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { answerAlways } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, pipe, String } from 'effect';

import { commonsDetailAnswer, ORIGINAL_ADDRESS } from '#tests/helpers/commons-detail-answer.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * The download of the original of Commons page 1, under the commercial licence mode every address defaults to.
 */
export const ORIGINAL_PATH = '/snapshots/commons%3A1/original';

/**
 * A Commons file under CC BY-SA 4.0 whose original is on the upload host.
 */
export const FREE_FILE = {
  licenceCode: 'cc-by-sa-4.0',
  licenceName: 'CC BY-SA 4.0',
  originalUrl: ORIGINAL_ADDRESS,
};

/**
 * Scripts what the network of the test answers: Commons answers with the file's detail, and every other host answers as
 * the given function says.
 */
export const serveCommons = Effect.fnUntraced(function* (fetch: FetchStub, file: typeof FREE_FILE, original: (url: string) => Response) {
  const detail = yield* commonsDetailAnswer(file);

  answerAlways(fetch, (input) => {
    const url = new Request(input).url;

    if (pipe(url, String.startsWith('https://commons.wikimedia.org/'))) {
      return Promise.resolve(new Response(detail));
    }

    return Promise.resolve(original(url));
  });
});

/**
 * A JPEG response of the given bytes.
 */
export const jpegOf = (bytes: Uint8Array<ArrayBuffer>) => {
  return () => {
    return new Response(bytes, {
      headers: {
        'content-length': `${bytes.byteLength}`,
        'content-type': 'image/jpeg',
      },
    });
  };
};

/**
 * A JPEG response whose body never ends: a chunk of the given size whenever it is read.
 */
export const endlessJpeg = (chunk: Uint8Array<ArrayBuffer>) => {
  return () => {
    return new Response(
      new ReadableStream<Uint8Array>({
        pull: (controller) => {
          controller.enqueue(chunk);
        },
      }),
      {
        headers: {
          'content-type': 'image/jpeg',
        },
      },
    );
  };
};

/**
 * The fixture whose Commons requests carry a user agent, as the deployed Worker's settings give them.
 */
export const snapshotStudio = studio({
  bindings: {
    WIKIMEDIA_USER_AGENT: 'studio-tests/1.0',
  },
});
