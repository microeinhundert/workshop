import { describe, it } from '@effect/vitest';
import { Result, Schema, String } from 'effect';
import { expect } from 'vite-plus/test';

import { requirePromptReferences, requireReferenceKey, requireReferencePurpose } from '@/features/drafts/model/reference-guards';

/**
 * Short lowercase keys that match the reference key pattern, reserved or not.
 */
const ReferenceKeyCandidate = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9_-]{0,39}$/u));

/**
 * Purposes within the length limit, blank or not.
 */
const BoundedPurpose = Schema.String.check(Schema.isMaxLength(500));

/**
 * Image counts of a draft: scene and person plus up to eight optional references.
 */
const ImageCount = Schema.Int.check(Schema.isBetween({ maximum: 10, minimum: 2 }));

/**
 * Whether a key names a slot that is not an optional reference: a primary image or a generated image tag.
 */
const isReservedKey = (key: string) => {
  return key === 'scene' || key === 'person' || String.startsWith('ref_image_')(key);
};

describe('Optional reference keys', () => {
  it.each(['scene', 'person', 'ref_image_2', '../outfit', 'Outfit', '', String.repeat(41)('x')])('rejects the key %j', (key) => {
    expect(Result.isFailure(requireReferenceKey(key))).toBe(true);
  });

  it.prop('accepts every short lowercase key that names no reserved slot', { key: ReferenceKeyCandidate }, ({ key }) => {
    return Result.isSuccess(requireReferenceKey(key)) === !isReservedKey(key);
  });
});

describe('Optional reference purposes', () => {
  it.each([' ', '', String.repeat(501)('x')])('rejects the purpose %j', (purpose) => {
    expect(Result.isFailure(requireReferencePurpose(purpose))).toBe(true);
  });

  it.prop('accepts exactly the purposes with visible text', { purpose: BoundedPurpose }, ({ purpose }) => {
    return Result.isSuccess(requireReferencePurpose(purpose)) === String.isNonEmpty(String.trim(purpose));
  });
});

describe('Prompt image citations', () => {
  it('rejects a prompt that cites an image beyond the attached ones', () => {
    expect(Result.isFailure(requirePromptReferences('Outfit from <ref_image_3>.', 3))).toBe(true);
  });

  it.prop('accepts a prompt citing any attached image', { count: ImageCount }, ({ count }) => {
    return Result.isSuccess(requirePromptReferences(`Use <ref_image_${count - 1}>.`, count));
  });
});
