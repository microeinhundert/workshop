import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';
import { Headers } from 'effect/http';

import { fetchMetadata } from '#src/app/http/fetch-metadata.ts';

describe('Fetch Metadata reader', () => {
  it('reads a header trimmed and lowercased', () => {
    const headers = Headers.fromInput({
      'sec-fetch-mode': ' Navigate ',
    });

    assert.deepStrictEqual(fetchMetadata(headers, 'sec-fetch-mode'), Option.some('navigate'));
  });

  it('counts an empty or missing header as absent', () => {
    const headers = Headers.fromInput({
      'sec-fetch-site': '  ',
    });

    assert.deepStrictEqual([fetchMetadata(headers, 'sec-fetch-site'), fetchMetadata(headers, 'sec-fetch-mode')], [Option.none(), Option.none()]);
  });
});
