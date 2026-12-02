import { assert, describe, it } from '@effect/vitest';
import { Array, ByteSize, Effect, pipe, String, Tuple } from 'effect';
import { UrlParams } from 'effect/http';

import { errorAnswer, responseText } from '#tests/helpers/response-bodies.ts';
import { redirectOf } from '#tests/helpers/response-redirects.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

/**
 * The connection form's action.
 */
const ACTION = '/actions/connection';

/**
 * A multipart form with the connection key, an optional file and a note of the given size.
 */
const multipartWith = (withFile: boolean, fieldBytes = 0, fileFirst = false) => {
  const form = new FormData();

  if (fileFirst) {
    form.append('file', new File(['content'], 'file.txt'));
  }

  form.append('key', TEST_KEY);

  if (withFile && !fileFirst) {
    form.append('file', new File(['content'], 'file.txt'));
  }

  if (fieldBytes > 0) {
    form.append('note', pipe('x', String.repeat(fieldBytes)));
  }

  return form;
};

describe('Submitted form bodies', () => {
  it.effect('reads a URL-encoded form', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.request(ACTION, {
        body: UrlParams.fromInput({
          key: TEST_KEY,
        }),
      });

      assert.deepStrictEqual(redirectOf(response), {
        location: '/connect?notice=connected',
        status: 303,
      });
    });
  });

  it.effect('keeps every value of a repeated field, which the connection form rejects', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.request(ACTION, {
        body: UrlParams.fromInput([
          ['key', TEST_KEY],
          ['key', 'second'],
        ]),
      });

      assert.strictEqual(response.status, 400);
    });
  });

  it.effect('reads the text parts of a multipart form', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.request(ACTION, {
        body: multipartWith(false, 10),
      });

      assert.strictEqual(response.status, 303);
    });
  });

  it.effect.each([
    {
      name: 'a JSON body',
      options: {
        body: {
          key: TEST_KEY,
        },
      },
    },
    {
      name: 'no body',
      options: {},
    },
    {
      name: 'a multipart body that is not multipart',
      options: {
        body: 'not multipart',
        headers: {
          'content-type': 'multipart/form-data; boundary=x',
        },
      },
    },
  ])('reads $name as an empty form, which the connection form rejects', ({ options }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.request(ACTION, options);

      const page = yield* responseText(response);
      assert.strictEqual(response.status, 400);
      assert.match(page, /id="status"/u);
    });
  });

  it.effect.each([
    {
      body: UrlParams.fromInput(
        Array.makeBy(1001, (index) => {
          return Tuple.make(`field${index}`, 'x');
        }),
      ),
      name: 'a URL-encoded form with too many fields',
    },
    {
      body: multipartWith(true),
      name: 'a multipart form with a file part',
    },
    {
      body: multipartWith(true, 0, true),
      name: 'a multipart form with a file part before its text fields',
    },
    {
      body: multipartWith(false, ByteSize.toNumberUnsafe(ByteSize.kibibytes(65))),
      name: 'a multipart form with a field that is too large',
    },
  ])('answers $name with the form-too-large failure', ({ body }) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.request(ACTION, {
        body,
      });

      const answer = yield* errorAnswer(response);
      assert.deepStrictEqual(answer, {
        body: {
          error: 'The submitted form is too large',
        },
        status: 413,
      });
    });
  });

  it.effect('reads no form for a request that is not a form action', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/actions/connection');

      assert.deepStrictEqual(redirectOf(response), {
        location: '/connect',
        status: 303,
      });
    });
  });
});
