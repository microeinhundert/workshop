import { assert, describe, it } from '@effect/vitest';
import { Result } from 'effect';

import { requireAttachmentMime } from '#src/features/drafts/api/attachment-mime-guard.ts';
import { png } from '#tests/helpers/png-images.ts';

describe('Attachment content', () => {
  it('identifies PNG content by its signature', () => {
    const mime = requireAttachmentMime(png());

    assert.deepStrictEqual(mime, Result.succeed('image/png'));
  });

  it('rejects HTML content as an unsupported format', () => {
    const mime = requireAttachmentMime(new TextEncoder().encode('<html>Not an image</html>'));

    assert.isTrue(Result.isFailure(mime));
  });
});
