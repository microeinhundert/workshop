import { describe, it } from '@effect/vitest';
import { Equal, Option, Result, Schema } from 'effect';
import { expect } from 'vite-plus/test';

import { png } from '#tests/helpers/images.ts';
import { ATTACHMENT_LIMIT, attachmentHttpFailure, requireAttachmentMime, requireAttachmentUrl } from '@/features/drafts/api/attachment-guards';
import { requireDownloadSize } from '@/shared/api/bounded-download';
import { AttachmentHttpFailure, AttachmentUrlRejected } from '@/shared/model/errors';

/**
 * Largest attachment the guards accept, in bytes.
 */
const UPLOAD_LIMIT = 9 * 1024 * 1024;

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

/**
 * HTTP statuses a file host can answer a download with that are not a success.
 */
const FailureStatus = Schema.Int.check(Schema.isBetween({ maximum: 599, minimum: 300 }));

/**
 * Attachment sizes up to twice the upload limit.
 */
const AttachmentSize = Schema.Int.check(Schema.isBetween({ maximum: UPLOAD_LIMIT * 2, minimum: 0 }));

describe('Attachment download URLs', () => {
  it.each([
    ['untrusted_host', 'https://unknown.example/photo?signature=secret'],
    ['untrusted_host', 'https://127.0.0.1/image'],
    ['untrusted_host', 'https://files.oaiusercontent.com.evil.test/image'],
    ['untrusted_host', 'https://blob.core.windows.net/photo'],
    ['untrusted_host', 'https://evilblob.core.windows.net/photo'],
    ['untrusted_host', 'https://oaisdmntprdenmarkeast.blob.core.windows.net.evil.test/photo'],
    ['non_https_url', 'http://files.oaiusercontent.com/photo?signature=secret'],
    ['non_https_url', 'http://oaisdmntprdenmarkeast.blob.core.windows.net/photo'],
    ['non_https_url', 'file:///tmp/photo.png'],
    ['embedded_credentials', 'https://private:secret@files.oaiusercontent.com/photo'],
    ['embedded_credentials', 'https://user:pass@oaisdmntprdenmarkeast.blob.core.windows.net/photo'],
    ['nonstandard_port', 'https://files.oaiusercontent.com:444/photo'],
    ['nonstandard_port', 'https://oaisdmntprdenmarkeast.blob.core.windows.net:444/photo'],
    ['url_fragment', 'https://files.oaiusercontent.com/photo#secret'],
  ])('rejects a URL for the %s reason: %s', (reason, url) => {
    expect(rejectionReasonOf(url)).toStrictEqual(Option.some(reason));
  });

  it.each([
    'https://files.oaiusercontent.com/photo?sig=test',
    'https://oaisdmntprcentralus.blob.core.windows.net/photo?sig=test',
    'https://another-account.blob.core.windows.net/photo?sig=test',
    'https://nested.account.blob.core.windows.net/photo?sig=test',
  ])('accepts the attachment host URL %s unchanged', (url) => {
    expect(requireAttachmentUrl({ download_url: url, file_id: 'file-scene' })).toStrictEqual(Result.succeed(url));
  });

  it('names only the hostname of a rejected HTTP URL', () => {
    expect(rejectedHostOf('https://unknown.example/private-photo?signature=secret')).toStrictEqual(Option.some('unknown.example'));
  });

  it('names no host for a rejected non-HTTP file pointer', () => {
    expect(rejectedHostOf('sediment://file-secret')).toStrictEqual(Option.some(null));
  });

  it.prop('rejects every port other than the HTTPS default', { port: NonstandardPort }, ({ port }) => {
    return Equal.equals(rejectionReasonOf(`https://files.oaiusercontent.com:${port}/photo`), Option.some('nonstandard_port'));
  });
});

describe('Attachment download failures', () => {
  it.prop('marks every failed status except a redirect as retryable', { status: FailureStatus }, ({ status }) => {
    return Equal.equals(attachmentHttpFailure({ status }).reason, AttachmentHttpFailure.make({ isRetryable: status >= 400, status }));
  });
});

describe('Attachment content', () => {
  it.prop('accepts exactly the attachments within the 9 MiB limit', { size: AttachmentSize }, ({ size }) => {
    return Result.isSuccess(requireDownloadSize(ATTACHMENT_LIMIT, size)) === size <= UPLOAD_LIMIT;
  });

  it('identifies PNG content by its signature', () => {
    expect(requireAttachmentMime(png())).toStrictEqual(Result.succeed('image/png'));
  });

  it('rejects HTML content as an unsupported format', () => {
    expect(Result.isFailure(requireAttachmentMime(new TextEncoder().encode('<html>Not an image</html>')))).toBe(true);
  });
});
