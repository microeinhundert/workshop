import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { readRecord, writeRecord } from '#src/features/capture/model/screenshot-record.ts';

/**
 * A seal as `capture` computes it: the hexadecimal SHA-256 of a screenshot and its text.
 */
const SEAL = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';

describe('Screenshot records', () => {
  it('writes the seal on the first line and the text after it', () => {
    const record = writeRecord({
      seal: SEAL,
      text: 'Connection\n\nConnect Black Forest Labs.',
    });

    assert.strictEqual(record, `sha256:${SEAL}\nConnection\n\nConnect Black Forest Labs.`);
  });

  it('reads the seal and the text a record holds', () => {
    const record = readRecord(`sha256:${SEAL}\nConnection\n\nConnect Black Forest Labs.`);

    assert.deepStrictEqual(
      record,
      Option.some({
        seal: SEAL,
        text: 'Connection\n\nConnect Black Forest Labs.',
      }),
    );
  });

  it('reads an empty text after the seal', () => {
    const record = readRecord(`sha256:${SEAL}\n`);

    assert.deepStrictEqual(
      record,
      Option.some({
        seal: SEAL,
        text: '',
      }),
    );
  });

  it.each([
    {
      content: 'Connection\n\nConnect Black Forest Labs.',
      kind: 'text without a seal',
    },
    {
      content: `sha256:${SEAL}`,
      kind: 'seal without a line break',
    },
    {
      content: 'sha256:not-hex\nConnection',
      kind: 'seal that is not a SHA-256 digest',
    },
    {
      content: '',
      kind: 'empty file',
    },
  ])('reads no record from a $kind', ({ content }) => {
    assert.isTrue(Option.isNone(readRecord(content)));
  });
});
