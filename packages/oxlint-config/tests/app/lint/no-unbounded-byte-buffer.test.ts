import { noUnboundedByteBuffer } from '#src/app/lint/no-unbounded-byte-buffer.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/no-unbounded-byte-buffer', noUnboundedByteBuffer, {
  invalid: [
    {
      code: 'const bytes = Stream.mkUint8Array(body);',
      errors: [
        {
          messageId: 'unboundedByteBuffer',
        },
      ],
    },
    {
      code: 'const bytes = body.pipe(Stream.mkUint8Array);',
      errors: [
        {
          messageId: 'unboundedByteBuffer',
        },
      ],
      name: 'a member passed as a value',
    },
    {
      code: 'const text = Stream.mkString(lines); const buffer = Stream.mkArrayBuffer(body);',
      errors: [
        {
          messageId: 'unboundedByteBuffer',
        },
        {
          messageId: 'unboundedByteBuffer',
        },
      ],
    },
    {
      code: 'const { mkUint8Array } = Stream; const bytes = mkUint8Array(body);',
      errors: [
        {
          messageId: 'unboundedByteBuffer',
        },
      ],
      name: 'a destructured member',
    },
  ],
  valid: ['const bytes = readBounded(body, checkSize, onError);', 'const chunks = Stream.runCollect(body);', 'const mapped = Stream.map(body, decode);'],
});
