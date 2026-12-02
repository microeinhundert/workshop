import { Function, Option } from 'effect';

import { diagnosticHost, type UrlPolicy } from '#src/shared/api/url-policy.ts';
import { DownloadHttpFailure, DownloadMediaTypeRefused, DownloadTooLarge, DownloadTransportFailed, DownloadUrlRefused, SnapshotDownloadFailedError, SnapshotDownloadRefusedError } from '#src/shared/model/snapshot-download-failures.ts';

/**
 * Every way a snapshot file fetch fails: refused by policy, or not delivered by the provider.
 */
export type SnapshotFileFailure = SnapshotDownloadFailedError | SnapshotDownloadRefusedError;

/**
 * The rejected host as the refusal reports it: present only when it is safe to report.
 */
const reportedHost = (host: Option.Option<string>) => {
  return Option.match(host, {
    onNone: Function.constant({}),
    onSome: (hostname) => {
      return {
        host: hostname,
      };
    },
  });
};

/**
 * The refusal of an address the download policy does not fetch from, the host named only when it is safe to report.
 */
export const urlRefused = (_policy: UrlPolicy, url: URL, rejection: string) => {
  return SnapshotDownloadRefusedError.make({
    message: `Studio refused to fetch the file: ${rejection}. The photograph's source page stays available.`,
    reason: DownloadUrlRefused.make({
      ...reportedHost(diagnosticHost(url)),
      rejection,
    }),
  });
};

/**
 * The refusal of an address that is not a URL.
 */
export const urlInvalid = () => {
  return SnapshotDownloadRefusedError.make({
    message: 'Studio refused to fetch the file: its address is not a valid URL. The photograph’s source page stays available.',
    reason: DownloadUrlRefused.make({
      rejection: 'invalid_url',
    }),
  });
};

/**
 * The refusal of a file whose declared media type is outside the allowed ones.
 */
export const mediaTypeRefused = () => {
  return SnapshotDownloadRefusedError.make({
    message: 'Studio refused the file: it is not a JPEG, PNG, TIFF or WebP image.',
    reason: DownloadMediaTypeRefused.make(),
  });
};

/**
 * The refusal of a file over the size cap.
 */
export const fileTooLarge = () => {
  return SnapshotDownloadRefusedError.make({
    message: 'Studio refused the file: it is larger than the download limit.',
    reason: DownloadTooLarge.make(),
  });
};

/**
 * The failure of a provider that could not be reached, did not answer in time or broke off.
 */
export const fileNotDelivered = () => {
  return SnapshotDownloadFailedError.make({
    message: 'The provider did not deliver the file. Try the download again.',
    reason: DownloadTransportFailed.make(),
  });
};

/**
 * The failure of a provider that answered with an error status, or with a redirect Studio does not follow.
 */
export const fileHttpFailure = ({ status }: { readonly status: number }) => {
  return SnapshotDownloadFailedError.make({
    message: `The provider answered with HTTP ${status}, which Studio does not follow or serve.`,
    reason: DownloadHttpFailure.make({
      status,
    }),
  });
};
