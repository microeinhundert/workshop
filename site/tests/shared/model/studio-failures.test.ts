import { assert, describe, it } from '@effect/vitest';
import { Schema } from 'effect';

import { AttachmentError, AttachmentTooLarge } from '@/shared/model/attachment-errors';
import { NotFoundError, StudioFailureSchema } from '@/shared/model/studio-failures';

describe('Studio failures', () => {
  it('gives custom failures their class name in diagnostics', () => {
    const failure = NotFoundError.make({ message: 'missing' });

    assert.strictEqual(failure.name, 'NotFoundError');
  });

  it('recognizes tagged application-owned failures', () => {
    const failure = AttachmentError.make({ message: 'test', reason: AttachmentTooLarge.make() });

    assert.isTrue(Schema.is(StudioFailureSchema)(failure));
  });
});
