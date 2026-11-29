import { assert, describe, it } from '@effect/vitest';

import { relaxationsOf, withChoice } from '#src/features/snapshots/model/snapshot-filter-choices.ts';

describe('Snapshot filter choices', () => {
  it('sets a filter to a choice the address can carry', () => {
    assert.deepStrictEqual(withChoice({}, 'minMegapixels', '6'), {
      minMegapixels: 6,
    });
  });

  it('leaves a filter out of the address when it is set back to its default', () => {
    assert.deepStrictEqual(
      withChoice(
        {
          licenceMode: 'noncommercial',
          orientation: 'portrait',
        },
        'licenceMode',
        'commercial',
      ),
      {
        orientation: 'portrait',
      },
    );
  });

  it('keeps the query as it is for a value the filter does not take', () => {
    assert.deepStrictEqual(
      withChoice(
        {
          orientation: 'portrait',
        },
        'orientation',
        'diagonal',
      ),
      {
        orientation: 'portrait',
      },
    );
  });

  it('offers to drop each narrowing filter and to include noncommercial licences', () => {
    const relaxations = relaxationsOf({
      cameraModel: 'X100V',
      minMegapixels: 12,
    });

    assert.deepStrictEqual(relaxations, [
      {
        label: 'Drop “At least 12 MP”',
        relaxed: {
          cameraModel: 'X100V',
        },
      },
      {
        label: 'Drop the camera model “X100V”',
        relaxed: {
          minMegapixels: 12,
        },
      },
      {
        label: 'Include noncommercial licences (CC BY-NC, CC BY-NC-SA)',
        relaxed: {
          cameraModel: 'X100V',
          licenceMode: 'noncommercial',
          minMegapixels: 12,
        },
      },
    ]);
  });

  it('offers nothing to relax for the default search with noncommercial licences already included', () => {
    assert.deepStrictEqual(
      relaxationsOf({
        licenceMode: 'noncommercial',
      }),
      [],
    );
  });
});
