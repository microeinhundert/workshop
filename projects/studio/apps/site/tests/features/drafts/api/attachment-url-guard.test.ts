import { assert, describe, it } from '@effect/vitest';
import { Equal, Option, Predicate, Result, Schema } from 'effect';

import { requireAttachmentUrl } from '#src/features/drafts/api/attachment-url-guard.ts';
import { AttachmentUrlRejected } from '#src/shared/model/attachment-failures.ts';

/**
 * The diagnostic of a download URL Studio refuses to fetch, or nothing when it may fetch it.
 */
const rejectionOf = (downloadUrl: string) => {
  const reason = Option.map(
    Result.getFailure(
      requireAttachmentUrl({
        download_url: downloadUrl,
        file_id: 'file-scene',
      }),
    ),
    (failure) => {
      return failure.reason;
    },
  );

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
const NonstandardPort = Schema.Int.check(
  Schema.isBetween({
    maximum: 65_535,
    minimum: 444,
  }),
);

describe('Attachment download URLs', () => {
  it.each([
    {
      reason: 'untrusted_host',
      url: 'https://unknown.example/photo?signature=secret',
    },
    {
      reason: 'untrusted_host',
      url: 'https://127.0.0.1/image',
    },
    {
      reason: 'untrusted_host',
      url: 'https://files.oaiusercontent.com.evil.test/image',
    },
    {
      reason: 'untrusted_host',
      url: 'https://blob.core.windows.net/photo',
    },
    {
      reason: 'untrusted_host',
      url: 'https://evilblob.core.windows.net/photo',
    },
    {
      reason: 'untrusted_host',
      url: 'https://oaisdmntprdenmarkeast.blob.core.windows.net.evil.test/photo',
    },
    {
      reason: 'non_https_url',
      url: 'http://files.oaiusercontent.com/photo?signature=secret',
    },
    {
      reason: 'non_https_url',
      url: 'http://oaisdmntprdenmarkeast.blob.core.windows.net/photo',
    },
    {
      reason: 'non_https_url',
      url: 'file:///tmp/photo.png',
    },
    {
      reason: 'embedded_credentials',
      url: 'https://private:secret@files.oaiusercontent.com/photo',
    },
    {
      reason: 'embedded_credentials',
      url: 'https://user:pass@oaisdmntprdenmarkeast.blob.core.windows.net/photo',
    },
    {
      reason: 'nonstandard_port',
      url: 'https://files.oaiusercontent.com:444/photo',
    },
    {
      reason: 'nonstandard_port',
      url: 'https://oaisdmntprdenmarkeast.blob.core.windows.net:444/photo',
    },
    {
      reason: 'url_fragment',
      url: 'https://files.oaiusercontent.com/photo#secret',
    },
  ])('rejects a URL for the $reason reason: $url', ({ reason, url }) => {
    assert.deepStrictEqual(rejectionReasonOf(url), Option.some(reason));
  });

  it.each([
    {
      url: 'https://files.oaiusercontent.com/photo?sig=test',
    },
    {
      url: 'https://oaisdmntprcentralus.blob.core.windows.net/photo?sig=test',
    },
    {
      url: 'https://another-account.blob.core.windows.net/photo?sig=test',
    },
    {
      url: 'https://nested.account.blob.core.windows.net/photo?sig=test',
    },
  ])('accepts the attachment host URL $url unchanged', ({ url }) => {
    const accepted = requireAttachmentUrl({
      download_url: url,
      file_id: 'file-scene',
    });

    assert.deepStrictEqual(accepted, Result.succeed(url));
  });

  it('names only the hostname of a rejected HTTP URL', () => {
    assert.deepStrictEqual(rejectedHostOf('https://unknown.example/private-photo?signature=secret'), Option.some('unknown.example'));
  });

  it('reports a rejected non-HTTP file pointer without a host', () => {
    const rejection = rejectionOf('sediment://file-secret');

    assert.deepStrictEqual(Option.map(rejection, Predicate.hasProperty('host')), Option.some(false));
  });

  it.prop(
    'rejects every port other than the HTTPS default',
    {
      port: NonstandardPort,
    },
    ({ port }) => {
      return Equal.equals(rejectionReasonOf(`https://files.oaiusercontent.com:${port}/photo`), Option.some('nonstandard_port'));
    },
  );
});
