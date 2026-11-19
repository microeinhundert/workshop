import { describe, it } from '@effect/vitest';
import { Equal, Option, Result, Schema } from 'effect';
import { expect } from 'vite-plus/test';

import { requireAttachmentUrl } from '@/features/drafts/api/attachment-guards';
import { AttachmentUrlRejected } from '@/shared/model/errors';

/**
 * The diagnostic of a download URL Studio refuses to fetch, or nothing when it may fetch it.
 */
const rejectionOf = (downloadUrl: string) => {
  const reason = Option.map(Result.getFailure(requireAttachmentUrl({ download_url: downloadUrl, file_id: 'file-scene' })), (failure) => {
    return failure.reason;
  });

  return Option.filter(reason, Schema.is(AttachmentUrlRejected));
};

/**
 * Why Studio refuses to fetch a download URL.
 */
const rejectionReasonOf = (downloadUrl: string) => {
  return Option.map(rejectionOf(downloadUrl), ({ rejection }) => {
    return rejection;
  });
};

/**
 * The host a refused download URL's diagnostic names.
 */
const rejectedHostOf = (downloadUrl: string) => {
  return Option.map(rejectionOf(downloadUrl), ({ host }) => {
    return host;
  });
};

/**
 * Ports a URL can name that differ from the HTTPS default.
 */
const NonstandardPort = Schema.Int.check(Schema.isBetween({ maximum: 65_535, minimum: 444 }));

describe('Attachment download URLs', () => {
  it.each([
    ['untrusted_host', 'https://unknown.example/photo?signature=secret'],
    ['non_https_url', 'http://files.oaiusercontent.com/photo?signature=secret'],
    ['embedded_credentials', 'https://private:secret@files.oaiusercontent.com/photo'],
    ['nonstandard_port', 'https://files.oaiusercontent.com:444/photo'],
    ['url_fragment', 'https://files.oaiusercontent.com/photo#secret'],
  ])('rejects a URL for the %s reason', (reason, url) => {
    expect(rejectionReasonOf(url)).toStrictEqual(Option.some(reason));
  });

  it('names only the hostname of a rejected HTTP URL', () => {
    expect(rejectedHostOf('https://unknown.example/private-photo?signature=secret')).toStrictEqual(Option.some('unknown.example'));
  });

  it('names no host for a rejected non-HTTP file pointer', () => {
    expect(rejectedHostOf('sediment://file-secret')).toStrictEqual(Option.some(null));
  });

  it('accepts a plain HTTPS URL on an attachment host', () => {
    expect(requireAttachmentUrl({ download_url: 'https://files.oaiusercontent.com/photo?sig=test', file_id: 'file-scene' })).toStrictEqual(Result.succeed('https://files.oaiusercontent.com/photo?sig=test'));
  });

  it.prop('rejects every port other than the HTTPS default', { port: NonstandardPort }, ({ port }) => {
    return Equal.equals(rejectionReasonOf(`https://files.oaiusercontent.com:${port}/photo`), Option.some('nonstandard_port'));
  });
});
