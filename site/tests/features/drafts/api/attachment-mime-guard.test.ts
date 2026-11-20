import { Result } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { png } from '#tests/helpers/png-images.ts';
import { requireAttachmentMime } from '@/features/drafts/api/attachment-mime-guard';

describe('Attachment content', () => {
  it('identifies PNG content by its signature', () => {
    expect(requireAttachmentMime(png())).toStrictEqual(Result.succeed('image/png'));
  });

  it('rejects HTML content as an unsupported format', () => {
    expect(Result.isFailure(requireAttachmentMime(new TextEncoder().encode('<html>Not an image</html>')))).toBe(true);
  });
});
