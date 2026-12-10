import { LookupTable } from '@microeinhundert/effect-kit';
import { SNAPSHOT_ORIGINAL_HOSTS, SNAPSHOT_VARIANT_HOSTS } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-hosts.ts';
import type { SnapshotDownloadVariant } from '@microeinhundert/studio-image-search/shared/model/snapshot-download-target.ts';
import { Array } from 'effect';

import { fileHttpFailure, urlInvalid, urlRefused } from '#src/features/snapshots/api/snapshot-file-refusals.ts';
import { EMBEDDED_CREDENTIALS, NON_HTTPS, NONSTANDARD_PORT, PRIVATE_ADDRESSES, requireUrlWith, type UrlFailures, type UrlPolicy } from '#src/shared/api/url-policy.ts';
import type { RedirectPolicy } from '#src/shared/api/vetted-redirects.ts';
import type { SnapshotDownloadFailedError, SnapshotDownloadRefusedError } from '#src/shared/model/snapshot-download-failures.ts';

/**
 * Most redirects Studio follows from a snapshot file's address to the file.
 */
const MAX_REDIRECTS = 3;

/**
 * How a snapshot file's address fails the policy.
 */
const FILE_URL_FAILURES: UrlFailures<SnapshotDownloadRefusedError> = {
  invalid: urlInvalid,
  rejected: urlRefused,
};

/**
 * The URL policy of files fetched from the given hosts, in the order its rules are checked: plain HTTPS on the default
 * port without user information, never an IP address or private host, and only a listed host, at the first request and
 * at every redirect.
 */
const policyOn = (hosts: readonly string[]): UrlPolicy => {
  return {
    advice: 'The photograph’s source page stays available.',
    rejections: [
      NON_HTTPS,
      EMBEDDED_CREDENTIALS,
      NONSTANDARD_PORT,
      ...PRIVATE_ADDRESSES,
      [
        'untrusted_host',
        (url) => {
          return !Array.contains(hosts, url.hostname);
        },
      ],
    ],
  };
};

/**
 * The hosts each variant is fetched from: the original only from the original hosts, the preview from the preview
 * hosts.
 */
const VARIANT_POLICIES = LookupTable.make<SnapshotDownloadVariant, UrlPolicy>({
  original: policyOn(SNAPSHOT_ORIGINAL_HOSTS),
  preview: policyOn(SNAPSHOT_VARIANT_HOSTS),
});

/**
 * How a variant's file follows redirects: every target passes the variant's URL policy, and a redirect without a target
 * or past the hop limit fails with its HTTP diagnostic.
 */
export const redirectsFor = (variant: SnapshotDownloadVariant): RedirectPolicy<SnapshotDownloadFailedError, SnapshotDownloadRefusedError> => {
  return {
    httpFailure: fileHttpFailure,
    maxRedirects: MAX_REDIRECTS,
    vet: (url, base) => {
      return requireUrlWith(FILE_URL_FAILURES, VARIANT_POLICIES.get(variant))(url, base);
    },
  };
};
