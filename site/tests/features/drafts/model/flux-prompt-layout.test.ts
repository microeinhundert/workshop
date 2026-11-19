import { describe, it } from '@effect/vitest';
import { Result } from 'effect';
import { expect } from 'vite-plus/test';

import { PERSON_ROW } from '#tests/helpers/draft-inputs.ts';
import { encodeFluxPromptLayout } from '@/features/drafts/model/flux-prompt-layout';

describe('FLUX prompt layout', () => {
  it('writes a row with the src_bbox and tgt_bbox keys of the FLUX bounding-box format', () => {
    expect(encodeFluxPromptLayout([PERSON_ROW])).toStrictEqual(
      Result.succeed('[{"desc":"The reference person wearing a blue jacket","from":"ref_image_1","id":"person_1","src_bbox":[50,100,950,900],"tgt_bbox":[100,300,900,700]}]'),
    );
  });
});
