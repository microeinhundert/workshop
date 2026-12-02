import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';
import { Headers } from 'effect/http';

import { answerFileRequest, FILE_ANSWER } from '#src/app/http/file-conditions.ts';

/**
 * The strong ETag of the file every case asks about.
 */
const ETAG = '"abc123"';

/**
 * The answer that serves the bytes between two offsets, both included.
 */
const partial = (start: number, end: number) => {
  return FILE_ANSWER.Partial({
    end,
    start,
  });
};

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

describe('File request range answers', () => {
  it.each([
    {
      expected: partial(0, 9),
      range: 'bytes=0-9',
    },
    {
      expected: partial(95, 99),
      range: 'bytes=-5',
    },
    {
      expected: partial(5, 99),
      range: 'bytes=5-',
    },
    {
      expected: partial(0, 99),
      range: 'bytes=0-999999999999999999999',
    },
    {
      expected: partial(0, 99),
      range: 'bytes=-1000',
    },
    {
      expected: partial(1, 1),
      range: 'bytes=1-1',
    },
    {
      expected: partial(0, 3),
      range: 'bytes=0-3,500-',
    },
    {
      expected: FILE_ANSWER.RangeNotSatisfiable(),
      range: 'bytes=100-',
    },
    {
      expected: FILE_ANSWER.RangeNotSatisfiable(),
      range: 'bytes=-0',
    },
    {
      expected: FILE_ANSWER.RangeNotSatisfiable(),
      range: 'bytes=0-1,5-6',
    },
    {
      expected: FILE_ANSWER.BadRange(),
      range: 'bytes=5-2',
    },
    {
      expected: FILE_ANSWER.BadRange(),
      range: 'bytes=abc',
    },
    {
      expected: FILE_ANSWER.BadRange(),
      range: 'bytes=',
    },
    {
      expected: FILE_ANSWER.BadRange(),
      range: 'bytes=-',
    },
    {
      expected: FILE_ANSWER.BadRange(),
      range: '0-9',
    },
    {
      expected: FILE_ANSWER.BadRange(),
      range: 'bytes=0-1,x',
    },
    {
      expected: FILE_ANSWER.Full(),
      range: 'items=0-1',
    },
  ])('answers Range: $range with $expected._tag', ({ expected, range }) => {
    assert.deepStrictEqual(
      answer({
        headers: {
          range,
        },
      }),
      expected,
    );
  });

  it.each([
    {
      expected: partial(0, 3),
      ifRange: ETAG,
      name: 'the ETag',
    },
    {
      expected: FILE_ANSWER.Full(),
      ifRange: '"other"',
      name: 'another ETag',
    },
    {
      expected: FILE_ANSWER.Full(),
      ifRange: `W/${ETAG}`,
      name: 'a weak ETag',
    },
    {
      expected: FILE_ANSWER.Full(),
      ifRange: 'Wed, 21 Oct 2015 07:28:00 GMT',
      name: 'a date, which a file without a modification time never matches',
    },
  ])('applies a range only when If-Range holds: $name', ({ expected, ifRange }) => {
    const headers = {
      'if-range': ifRange,
      range: 'bytes=0-3',
    };

    assert.deepStrictEqual(
      answer({
        headers,
      }),
      expected,
    );
  });

  it('applies a range as the whole file only for GET, files served in ranges and files that are not empty', () => {
    const headers = {
      range: 'bytes=0-3',
    };

    assert.deepStrictEqual(
      [
        answer({
          headers,
          method: 'HEAD',
        }),
        answer({
          acceptsRanges: false,
          headers,
        }),
        answer({
          headers,
          size: 0,
        }),
      ],
      [FILE_ANSWER.Full(), FILE_ANSWER.Full(), FILE_ANSWER.Full()],
    );
  });

  it('applies a range to a file without an ETag when no If-Range is sent', () => {
    const headers = {
      range: 'bytes=0-3',
    };

    assert.deepStrictEqual(
      answer({
        etag: Option.none(),
        headers,
      }),
      partial(0, 3),
    );
  });
});
