import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { scriptedFetch } from '@microeinhundert/test-kit';
import { Array, Effect, Schema } from 'effect';

import { commonsDetailAnswer, commonsSearchAnswer, type CommonsSearchAnswerPage } from '#tests/helpers/commons-answers.ts';
import { answer } from '#tests/helpers/commons-fixtures.ts';
import { CONFIGURED, detailThrough, searchThrough } from '#tests/helpers/commons-search.ts';

/**
 * Encodes an answer as the JSON text Commons sends.
 */
const encodeAnswer = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * A file page of a JPEG on the Commons upload host, under a licence the finder passes.
 */
const FILE_PAGE: CommonsSearchAnswerPage = {
  imageinfo: [
    {
      descriptionurl: 'https://commons.wikimedia.org/wiki/File:Street.jpg',
      extmetadata: {
        License: {
          value: 'cc-by-sa-4.0',
        },
        LicenseShortName: {
          value: 'CC BY-SA 4.0',
        },
      },
      height: 3000,
      mime: 'image/jpeg',
      thumbheight: 480,
      thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Street.jpg/640px-Street.jpg',
      thumbwidth: 640,
      url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/Street.jpg',
      width: 4000,
    },
  ],
  pageid: 7,
  title: 'File:Street.jpg',
};

layer(NodeServices.layer)('Commons answer builders', (it) => {
  it.effect('build a search answer whose pages the adapter reads as candidates, and that does not continue', () => {
    return Effect.gen(function* () {
      const body = yield* encodeAnswer(commonsSearchAnswer([FILE_PAGE]));

      const page = yield* searchThrough(scriptedFetch(answer(body, 200)), CONFIGURED);

      assert.deepStrictEqual(
        [
          Array.map(page.candidates, (candidate) => {
            return candidate.id;
          }),
          page.continuation._tag,
        ],
        [['commons:7'], 'None'],
      );
    });
  });

  it.effect('build a detail answer the adapter reads as the detail of its page', () => {
    return Effect.gen(function* () {
      const body = yield* encodeAnswer(commonsDetailAnswer(FILE_PAGE));

      const detail = yield* detailThrough(scriptedFetch(answer(body, 200)), CONFIGURED);

      assert.strictEqual(detail.id, 'commons:7');
    });
  });
});
