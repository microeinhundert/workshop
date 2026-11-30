import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';
import { Headers } from 'effect/http';

import { answerFileRequest, FILE_ANSWER } from '#src/app/http/file-conditions.ts';

/**
 * The strong ETag of the file every case asks about.
 */
const ETAG = '"abc123"';

/**
 * What a case's request says: its headers, and the file it asks about unless the case changes it.
 */
interface Ask {
  readonly acceptsRanges?: boolean;
  readonly etag?: Option.Option<string>;
  readonly headers?: {
    readonly [key: string]: string;
  };
  readonly method?: string;
  readonly size?: number;
}

/**
 * The answer to a request for a 100-byte file served in ranges, with the given headers.
 */
const answer = ({ acceptsRanges = true, etag = Option.some(ETAG), headers = {}, method = 'GET', size = 100 }: Ask) => {
  return answerFileRequest({
    acceptsRanges,
    etag,
    headers: Headers.fromInput(headers),
    method,
    size,
  });
};

describe('File request answers', () => {
  it('answers a request without conditions with the whole file', () => {
    assert.deepStrictEqual(answer({}), FILE_ANSWER.Full());
  });

  it.each([
    {
      expected: FILE_ANSWER.NotModified(),
      headers: {
        'if-none-match': ETAG,
      },
      name: 'the ETag',
    },
    {
      expected: FILE_ANSWER.NotModified(),
      headers: {
        'if-none-match': 'abc123',
      },
      name: 'the ETag unquoted',
    },
    {
      expected: FILE_ANSWER.NotModified(),
      headers: {
        'if-none-match': `W/${ETAG}`,
      },
      name: 'the ETag as a weak one',
    },
    {
      expected: FILE_ANSWER.NotModified(),
      headers: {
        'if-none-match': '"other", "abc123"',
      },
      name: 'the ETag among others',
    },
    {
      expected: FILE_ANSWER.NotModified(),
      headers: {
        'if-none-match': '*',
      },
      name: 'the wildcard',
    },
    {
      expected: FILE_ANSWER.Full(),
      headers: {
        'if-none-match': '"other"',
      },
      name: 'another ETag',
    },
  ])('answers an If-None-Match naming $name: $expected._tag', ({ expected, headers }) => {
    assert.deepStrictEqual(
      answer({
        headers,
      }),
      expected,
    );
  });

  it.each([
    {
      expected: FILE_ANSWER.Full(),
      headers: {
        'if-match': ETAG,
      },
      name: 'the ETag',
    },
    {
      expected: FILE_ANSWER.Full(),
      headers: {
        'if-match': '*',
      },
      name: 'the wildcard',
    },
    {
      expected: FILE_ANSWER.PreconditionFailed(),
      headers: {
        'if-match': '"other"',
      },
      name: 'another ETag',
    },
    {
      expected: FILE_ANSWER.PreconditionFailed(),
      headers: {
        'if-match': `W/${ETAG}`,
      },
      name: 'a weak ETag, which never matches',
    },
    {
      expected: FILE_ANSWER.PreconditionFailed(),
      headers: {
        'if-match': '"other"',
        'if-none-match': ETAG,
      },
      name: 'another ETag, before If-None-Match is read',
    },
  ])('answers an If-Match naming $name: $expected._tag', ({ expected, headers }) => {
    assert.deepStrictEqual(
      answer({
        headers,
      }),
      expected,
    );
  });

  it('ignores conditions on a file without an ETag', () => {
    const headers = {
      'if-match': '"other"',
      'if-none-match': '*',
    };

    assert.deepStrictEqual(
      answer({
        etag: Option.none(),
        headers,
      }),
      FILE_ANSWER.Full(),
    );
  });
});
