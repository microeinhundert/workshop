import { assert, describe, it } from '@effect/vitest';
import { Option, Result, Schema } from 'effect';

import { requireWebImageUrl } from '#src/features/drafts/api/web-image-url-policy.ts';
import { AttachmentUrlRejected } from '#src/shared/model/attachment-failures.ts';

/**
 * Why Studio refuses to fetch a web image URL, or nothing when it may fetch it.
 */
const rejectionReasonOf = (imageUrl: string) => {
  const reason = Option.map(Result.getFailure(requireWebImageUrl(imageUrl)), (failure) => {
    return failure.reason;
  });

  return Option.map(Option.filter(reason, Schema.is(AttachmentUrlRejected)), ({ rejection }) => {
    return rejection;
  });
};

describe('Web image URLs', () => {
  it.each([
    {
      reason: 'non_https_url',
      url: 'http://images.example.com/photo.jpg',
    },
    {
      reason: 'non_https_url',
      url: 'data:image/png;base64,AAAA',
    },
    {
      reason: 'embedded_credentials',
      url: 'https://user:secret@images.example.com/photo.jpg',
    },
    {
      reason: 'nonstandard_port',
      url: 'https://images.example.com:8443/photo.jpg',
    },
    {
      reason: 'ip_address_host',
      url: 'https://169.254.169.254/latest/meta-data',
    },
    {
      reason: 'ip_address_host',
      url: 'https://2130706433/photo.jpg',
    },
    {
      reason: 'ip_address_host',
      url: 'https://[::1]/photo.jpg',
    },
    {
      reason: 'non_public_host',
      url: 'https://localhost/photo.jpg',
    },
    {
      reason: 'non_public_host',
      url: 'https://intranet/photo.jpg',
    },
    {
      reason: 'non_public_host',
      url: 'https://printer.local/photo.jpg',
    },
    {
      reason: 'non_public_host',
      url: 'https://metadata.google.internal/photo.jpg',
    },
    {
      reason: 'non_public_host',
      url: 'https://localhost./photo.jpg',
    },
    {
      reason: 'non_public_host',
      url: 'https://printer.local./photo.jpg',
    },
  ])('rejects a URL for the $reason reason: $url', ({ reason, url }) => {
    assert.deepStrictEqual(rejectionReasonOf(url), Option.some(reason));
  });

  it.each([
    {
      url: 'https://upload.wikimedia.org/wikipedia/commons/a/a9/Example.jpg',
    },
    {
      url: 'https://images.example.com/photo.jpg?w=1024',
    },
  ])('accepts the public image URL $url unchanged', ({ url }) => {
    assert.deepStrictEqual(requireWebImageUrl(url), Result.succeed(url));
  });

  it('resolves a relative redirect target against the URL that answered with it', () => {
    assert.deepStrictEqual(requireWebImageUrl('/files/photo.jpg', 'https://images.example.com/p/1'), Result.succeed('https://images.example.com/files/photo.jpg'));
  });
});
