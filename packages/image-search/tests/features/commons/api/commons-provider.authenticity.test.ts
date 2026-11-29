import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, flow, String } from 'effect';

import type { Snapshot } from '#src/shared/model/snapshot.ts';
import { described, withExif } from '#tests/helpers/commons-edits.ts';
import { firstDatedSnapshot } from '#tests/helpers/commons-search.ts';

layer(NodeServices.layer)('Commons provider authenticity', (it) => {
  it.effect('judges a creator-declared SOOC from the description, never as verified', () => {
    return Effect.gen(function* () {
      const edit = yield* described('ImageDescription', 'Sunset, SOOC, no filters');
      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.authenticity, {
        reasons: ['The creator states it is straight out of camera'],
        status: 'creator-declared-sooc',
      });
    });
  });

  it.effect('makes no guarantee for EXIF camera data with no editing evidence', () => {
    return Effect.gen(function* () {
      const edit = yield* withExif('Make', 'Canon');
      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.authenticity, {
        reasons: ['EXIF camera: Canon EOS R6'],
        status: 'no-guarantee',
      });
    });
  });

  it.effect('leaves authenticity unknown with no evidence at all', () => {
    return Effect.gen(function* () {
      const snapshot = yield* firstDatedSnapshot(String.replace('"name": "Model"', '"name": "Other"'));

      assert.deepStrictEqual(snapshot.authenticity, {
        reasons: [],
        status: 'unknown',
      });
    });
  });

  it.effect.each<{
    readonly field: string;
    readonly reason: string;
    readonly status: Snapshot['authenticity']['status'];
    readonly text: string;
  }>([
    {
      field: 'Categories',
      reason: 'Category: AI-generated images',
      status: 'ai-generated',
      text: 'Photographs of Berlin|AI-generated images',
    },
    {
      field: 'ImageDescription',
      reason: 'Description: Created with Stable Diffusion',
      status: 'ai-generated',
      text: 'Created with Stable Diffusion',
    },
    {
      field: 'Categories',
      reason: 'Category: Tilt-shift photography',
      status: 'stylized',
      text: 'Tilt-shift photography|HDR photography',
    },
    {
      field: 'Categories',
      reason: 'Category: HDR photography',
      status: 'heavily-processed',
      text: 'HDR photography',
    },
    {
      field: 'ImageDescription',
      reason: 'Description: A photomontage of two days',
      status: 'heavily-processed',
      text: 'A photomontage of two days',
    },
    {
      field: 'Categories',
      reason: 'The creator states it is straight out of camera',
      status: 'creator-declared-sooc',
      text: 'Straight out of camera|Berlin',
    },
  ])('judges the $field $text as $status: $reason', ({ field, reason, status, text }) => {
    return Effect.gen(function* () {
      const edit = yield* described(field, text);
      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.authenticity, {
        reasons: [reason],
        status,
      });
    });
  });

  it.effect('does not take a photograph of artificial intelligence for a generated image', () => {
    return Effect.gen(function* () {
      const edit = yield* described('Categories', 'Robots at exhibitions|Artificial intelligence');
      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.authenticity.status, 'no-guarantee');
    });
  });

  it.effect('judges an editor in the EXIF software as edited, ahead of a SOOC statement', () => {
    return Effect.gen(function* () {
      const software = yield* withExif('Software', 'Adobe Photoshop Lightroom 6.0');
      const sooc = yield* described('ImageDescription', 'SOOC');
      const snapshot = yield* firstDatedSnapshot(flow(software, sooc));

      assert.deepStrictEqual(snapshot.authenticity, {
        reasons: ['EXIF Software: Adobe Photoshop Lightroom 6.0'],
        status: 'edited',
      });
    });
  });

  it.effect('does not take a camera firmware version for an editor', () => {
    return Effect.gen(function* () {
      const edit = yield* withExif('Software', 'Ver.1.01');
      const snapshot = yield* firstDatedSnapshot(edit);

      assert.strictEqual(snapshot.authenticity.status, 'no-guarantee');
    });
  });
});
