import { assert, describe, it } from '@effect/vitest';
import { assertSome } from '@effect/vitest/utils';
import { Option } from 'effect';

import { draftFromLegacy, generationFromLegacy, groupFromLegacy } from '#src/app/r2-copy/model/legacy-record-conversion.ts';
import { legacyDraft, legacyGeneration, legacyGroup, legacyTombstone } from '#tests/helpers/r2-layout-records.ts';

describe('Conversion of the R2 records', () => {
  it('converts a bulk group into a group that lists no members and counts only the submitted ones', () => {
    const { value: group } = groupFromLegacy(legacyGroup(['bgi_one', 'bgi_two']));

    assert.strictEqual(group.kind, 'group');
    assert.notProperty(group, 'members');
    assert.strictEqual(group.status, 'Ready');
    assert.deepStrictEqual(group.projection, {
      count: 2,
      counts: {
        active: 0,
        deleted: 0,
        failed: 0,
        ready: 2,
        unknown: 0,
      },
      coverRequestId: Option.some('bgi_one'),
      status: 'Ready',
    });
  });

  it('converts the source draft of a bulk group with typed stage answers', () => {
    const { value: group } = groupFromLegacy(legacyGroup(['bgi_one']));

    assert.strictEqual(group.input?.answers.operation?.id, 'replace');
  });

  it('keeps a deleted bulk group a tombstone', () => {
    const deleted = {
      ...legacyGroup(['bgi_one']),
      status: 'Deleted' as const,
    };

    const { value: group } = groupFromLegacy(deleted);

    assert.isTrue(group.isDeleted);
  });

  it('makes a bulk member join its group in bulk at its creation time', () => {
    const member = legacyGeneration({
      batchId: 'group',
      minutes: 2,
      requestId: 'bgi_two',
    });

    const { value: generation } = generationFromLegacy(member);

    assert.strictEqual(generation.groupId, 'group');
    assert.strictEqual(generation.origin, 'bulk');
    assert.deepStrictEqual(generation.created, member.created);
    assert.notProperty(generation, 'batchIndex');
  });

  it('leaves a generation outside any group alone', () => {
    const { value: generation } = generationFromLegacy(
      legacyGeneration({
        requestId: 'alone',
      }),
    );

    assert.isUndefined(generation.groupId);
    assert.isUndefined(generation.origin);
  });

  it('converts the saved input of a generation with typed stage answers', () => {
    const { issues, value: generation } = generationFromLegacy(
      legacyGeneration({
        requestId: 'alone',
      }),
    );

    assertSome(Option.fromUndefinedOr(generation.input?.answers.hairstyle?.hasLongVisibleHair), true);
    assert.deepStrictEqual(issues, []);
  });

  it('keeps a deleted generation a tombstone', () => {
    const { value: generation } = generationFromLegacy(legacyTombstone('deleted'));

    assert.isTrue(generation.isDeleted);
    assert.isUndefined(generation.input);
  });

  it('converts a draft with typed stage answers in place of its choices', () => {
    const { value: draft } = draftFromLegacy(legacyDraft());

    assert.strictEqual(draft.answers.target?.id, 'seated_woman');
    assert.notProperty(draft, 'choices');
  });
});
