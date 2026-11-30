import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { collectionMarks } from '#src/features/snapshots/model/snapshot-collection-marks.ts';
import { ADA, BEN } from '#tests/helpers/snapshot-choice-fixtures.ts';
import { SUMMER, SUMMER_ID, WINTER } from '#tests/helpers/snapshot-collection-fixtures.ts';

describe('Snapshot collection marks', () => {
  it('mark the collections that hold the snapshot, in the order of the collections', () => {
    const marks = collectionMarks(
      [WINTER, SUMMER],
      [
        {
          collectionId: SUMMER_ID,
          snapshotId: ADA.id,
        },
      ],
      Option.some(ADA.id),
    );

    assert.deepStrictEqual(
      Array.map(marks, (mark) => {
        return [mark.name, mark.isMember];
      }),
      [
        ['Winter lights', false],
        ['Summer streets', true],
      ],
    );
  });

  it('mark no collection for a snapshot that is in none, or while none is named', () => {
    const memberships = [
      {
        collectionId: SUMMER_ID,
        snapshotId: ADA.id,
      },
    ];

    assert.isFalse(collectionMarks([SUMMER], memberships, Option.some(BEN.id))[0]?.isMember);
    assert.isFalse(collectionMarks([SUMMER], memberships, Option.none())[0]?.isMember);
  });
});
