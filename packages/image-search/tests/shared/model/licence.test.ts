import { assert, describe, it } from '@effect/vitest';

import { isLicenceAllowed, type LicenceKind, licenceObligations } from '#src/shared/model/licence.ts';

describe('Licence', () => {
  it.each<{
    readonly commercial: boolean;
    readonly kind: LicenceKind;
    readonly noncommercial: boolean;
  }>([
    {
      commercial: true,
      kind: 'cc0',
      noncommercial: true,
    },
    {
      commercial: true,
      kind: 'public-domain',
      noncommercial: true,
    },
    {
      commercial: true,
      kind: 'cc-by',
      noncommercial: true,
    },
    {
      commercial: true,
      kind: 'cc-by-sa',
      noncommercial: true,
    },
    {
      commercial: false,
      kind: 'cc-by-nc',
      noncommercial: true,
    },
    {
      commercial: false,
      kind: 'cc-by-nc-sa',
      noncommercial: true,
    },
    {
      commercial: false,
      kind: 'cc-by-nd',
      noncommercial: false,
    },
    {
      commercial: false,
      kind: 'cc-by-nc-nd',
      noncommercial: false,
    },
    {
      commercial: false,
      kind: 'unknown',
      noncommercial: false,
    },
  ])('allows $kind: commercial $commercial, noncommercial $noncommercial', ({ commercial, kind, noncommercial }) => {
    assert.deepStrictEqual([isLicenceAllowed(kind, 'commercial'), isLicenceAllowed(kind, 'noncommercial')], [commercial, noncommercial]);
  });

  it.each<{
    readonly attribution: boolean;
    readonly kind: LicenceKind;
    readonly noncommercial: boolean;
    readonly shareAlike: boolean;
  }>([
    {
      attribution: false,
      kind: 'cc0',
      noncommercial: false,
      shareAlike: false,
    },
    {
      attribution: true,
      kind: 'cc-by',
      noncommercial: false,
      shareAlike: false,
    },
    {
      attribution: true,
      kind: 'cc-by-sa',
      noncommercial: false,
      shareAlike: true,
    },
    {
      attribution: true,
      kind: 'cc-by-nc-sa',
      noncommercial: true,
      shareAlike: true,
    },
    {
      attribution: true,
      kind: 'unknown',
      noncommercial: true,
      shareAlike: true,
    },
  ])('states what $kind asks of its user', ({ attribution, kind, noncommercial, shareAlike }) => {
    assert.deepStrictEqual(licenceObligations(kind), {
      attribution,
      noncommercial,
      shareAlike,
    });
  });
});
