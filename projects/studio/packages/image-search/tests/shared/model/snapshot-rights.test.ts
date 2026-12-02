import { describe, it } from '@effect/vitest';
import { assertFailure, assertSuccess } from '@effect/vitest/utils';

import { LicenceNotPermitted, LicenceUnknown, ProviderRestricted } from '#src/shared/model/snapshot-failures.ts';
import { requireDownloadRights } from '#src/shared/model/snapshot-rights.ts';
import { detailWith } from '#tests/helpers/snapshot-details.ts';

describe('Snapshot rights', () => {
  it('lets a photograph whose licence permits the use be downloaded', () => {
    const detail = detailWith();

    assertSuccess(requireDownloadRights(detail, 'commercial'), detail);
  });

  it('fails closed on a licence the provider does not state, states twice or names unclassifiably', () => {
    const detail = detailWith({
      licence: {
        kind: 'unknown',
      },
    });

    assertFailure(requireDownloadRights(detail, 'noncommercial'), LicenceUnknown.make());
  });

  it('refuses a noncommercial licence for a commercial use but not for a noncommercial one', () => {
    const detail = detailWith({
      licence: {
        kind: 'cc-by-nc',
      },
    });

    assertFailure(requireDownloadRights(detail, 'commercial'), LicenceNotPermitted.make());
    assertSuccess(requireDownloadRights(detail, 'noncommercial'), detail);
  });

  it('refuses a no-derivatives licence for every use, since the photograph is adapted into compositions', () => {
    const detail = detailWith({
      licence: {
        kind: 'cc-by-nd',
      },
    });

    assertFailure(requireDownloadRights(detail, 'noncommercial'), LicenceNotPermitted.make());
  });

  it('names the restrictions a provider states on reuse instead of circumventing them', () => {
    const detail = detailWith({
      restrictions: ['personality', 'trademarked'],
    });

    assertFailure(
      requireDownloadRights(detail, 'commercial'),
      ProviderRestricted.make({
        restrictions: ['personality', 'trademarked'],
      }),
    );
  });
});
