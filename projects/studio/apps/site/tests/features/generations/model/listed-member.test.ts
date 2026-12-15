import { assert, describe, it } from '@effect/vitest';
import { Predicate } from 'effect';

import { ListedMember } from '#src/features/generations/model/listed-member.ts';
import { promptedGeneration } from '#tests/helpers/generation-records.ts';

describe('ListedMember', () => {
  it('lists a generation with its identity and status but without its input', () => {
    const generation = promptedGeneration('request-1', 'A woman on a beach');
    const listed = ListedMember.of(generation);

    assert.deepStrictEqual([listed.ref, listed.status, listed.isReady, Predicate.hasProperty(listed, 'input')], [generation.ref, 'Ready', true, false]);
  });
});
