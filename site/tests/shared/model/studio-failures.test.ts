import { layer } from '@effect/vitest';
import { assertTrue, strictEqual } from '@effect/vitest/utils';
import { Layer, Schema } from 'effect';

import { AttachmentError, AttachmentTooLarge } from '@/shared/model/attachment-errors';
import { NotFoundError, StudioFailureSchema } from '@/shared/model/studio-failures';

layer(Layer.empty)('Typed Studio failures', (it) => {
  it('gives custom failures their class name in diagnostics', () => {
    strictEqual(NotFoundError.make({ message: 'missing' }).name, 'NotFoundError');
  });

  it('recognizes tagged application-owned failures', () => {
    assertTrue(AttachmentError.make({ message: 'test', reason: AttachmentTooLarge.make() }).pipe(Schema.is(StudioFailureSchema)));
  });
});
