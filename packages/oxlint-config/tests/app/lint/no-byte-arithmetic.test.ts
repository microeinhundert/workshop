import { noByteArithmetic } from '#src/app/lint/no-byte-arithmetic.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/no-byte-arithmetic', noByteArithmetic, {
  invalid: [
    {
      code: 'const limit = 9 * 1024 * 1024;',
      errors: [
        {
          messageId: 'byteArithmetic',
        },
      ],
    },
    {
      code: 'const preview = 1024 * 256;',
      errors: [
        {
          messageId: 'byteArithmetic',
        },
      ],
    },
    {
      code: 'const kibibytes = size / 1024;',
      errors: [
        {
          messageId: 'byteArithmetic',
        },
      ],
    },
    {
      code: 'const megabyte = 1_048_576;',
      errors: [
        {
          messageId: 'byteArithmetic',
        },
      ],
    },
    {
      code: 'const gibibyte = 1073741824;',
      errors: [
        {
          messageId: 'byteArithmetic',
        },
      ],
    },
    {
      code: 'const megabyte = 1024 ** 2;',
      errors: [
        {
          messageId: 'byteArithmetic',
        },
      ],
    },
    {
      code: 'const gibibyte = 1 << 30;',
      errors: [
        {
          messageId: 'byteArithmetic',
        },
      ],
    },
    {
      code: 'const label = `${(size / mebibyte).toFixed(1)} MB`;',
      errors: [
        {
          messageId: 'byteArithmetic',
        },
      ],
    },
    {
      code: 'const label = `${kilobytes} KB`;',
      errors: [
        {
          messageId: 'byteArithmetic',
        },
      ],
    },
    {
      code: 'const label = `about ${gigabytes}GB`;',
      errors: [
        {
          messageId: 'byteArithmetic',
        },
      ],
    },
    {
      code: 'const limit = 33_554_432;',
      errors: [
        {
          messageId: 'byteArithmetic',
        },
      ],
    },
    {
      code: 'const factor = base ** unit;',
      errors: [
        {
          messageId: 'byteArithmetic',
        },
      ],
    },
    {
      code: 'const factor = 1000 ** unit;',
      errors: [
        {
          messageId: 'byteArithmetic',
        },
      ],
    },
    {
      code: 'const factor = sizes.base ** (index + 1);',
      errors: [
        {
          messageId: 'byteArithmetic',
        },
      ],
    },
  ],
  valid: [
    'const limit = ByteSize.mebibytes(9);',
    'const bytes = ByteSize.toNumberUnsafe(ByteSize.kibibytes(256));',
    'const viewport = { height: 768, width: 1024 };',
    'const area = width * 1000;',
    'const next = size + 1024;',
    "const label = '1024 KiB';",
    'const flags = mask << 4;',
    'const square = 1000 ** 2;',
    'const label = `${size} KiB`;',
    "const unit = 'MB';",
    'const label = `${count} MBs of text`;',
    'const area = side ** 2;',
    'const states = 2 ** bits;',
    'const delay = GROWTH ** retries;',
    'const version = 0x02_10_00_00;',
    'const pixels = 16_000_000;',
    'const width = 2048;',
    {
      code: 'const factor = base ** unit; const limit = 33_554_432;',
      filename: '/repo/apps/site/src/shared/lib/byte-size-label.ts',
    },
    {
      code: 'export const MAX_ORIGINAL_BYTES = 33_554_432;',
      filename: '/repo/packages/image-search/src/shared/model/snapshot-download-target.ts',
    },
  ],
});
