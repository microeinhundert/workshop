import { assert, describe, it } from '@effect/vitest';

import { openverseLicence } from '#src/features/openverse/model/openverse-licence.ts';
import type { LicenceKind } from '#src/shared/model/licence.ts';

describe('Openverse licence', () => {
  it.each<{
    readonly code: string;
    readonly kind: LicenceKind;
  }>([
    {
      code: 'by',
      kind: 'cc-by',
    },
    {
      code: 'by-sa',
      kind: 'cc-by-sa',
    },
    {
      code: 'by-nc',
      kind: 'cc-by-nc',
    },
    {
      code: 'by-nc-sa',
      kind: 'cc-by-nc-sa',
    },
    {
      code: 'by-nd',
      kind: 'cc-by-nd',
    },
    {
      code: 'by-nc-nd',
      kind: 'cc-by-nc-nd',
    },
    {
      code: 'cc0',
      kind: 'cc0',
    },
    {
      code: 'pdm',
      kind: 'public-domain',
    },
    {
      code: 'sampling+',
      kind: 'unknown',
    },
  ])('classifies the code $code as $kind', ({ code, kind }) => {
    assert.strictEqual(
      openverseLicence({
        license: code,
      }).kind,
      kind,
    );
  });

  it('names the licence with its version and gives the address of its terms when Openverse states them', () => {
    assert.deepStrictEqual(
      openverseLicence({
        license: 'by-sa',
        license_url: 'https://creativecommons.org/licenses/by-sa/4.0/',
        license_version: '4.0',
      }),
      {
        kind: 'cc-by-sa',
        name: 'CC BY-SA 4.0',
        url: 'https://creativecommons.org/licenses/by-sa/4.0/',
      },
    );
  });

  it('names the licence without a version when Openverse states none, and names no licence it cannot classify', () => {
    assert.deepStrictEqual(
      [
        openverseLicence({
          license: 'cc0',
          license_version: null,
        }),
        openverseLicence({
          license: 'sampling+',
          license_version: '1.0',
        }),
      ],
      [
        {
          kind: 'cc0',
          name: 'CC0',
        },
        {
          kind: 'unknown',
        },
      ],
    );
  });
});
