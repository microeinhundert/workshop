import { describe, it } from '@effect/vitest';
import { Array, Effect, Option, Schema, String } from 'effect';
import { expect } from 'vite-plus/test';

import { generationPath } from '#tests/helpers/addresses.ts';
import { isStored, removeStored } from '#tests/helpers/bucket.ts';
import { CAPTION, layout } from '#tests/helpers/draft-inputs.ts';
import { png } from '#tests/helpers/png-images.ts';
import { completed, freshVersion, prepared, referencePurposes, upload } from '#tests/helpers/reference-scenarios.ts';
import { responseText } from '#tests/helpers/response-bodies.ts';
import { imageKey, jobKey } from '#tests/helpers/storage-keys.ts';
import { type Studio, studio } from '#tests/helpers/studio-fixture.ts';
import { FluxPromptLayoutSchema } from '@/features/drafts/model/flux-prompt-layout';

/**
 * Body of the most recent paid BFL submission, failing the test when nothing was submitted.
 */
const latestSubmission = Effect.fn('latestSubmission')(function* (fixture: Studio) {
  const submissions = yield* fixture.submissions;

  return Option.getOrThrow(Array.last(submissions));
});

describe('Optional references in generation and versioning', () => {
  it.effect('sends scene, identity, then optional references in saved order', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* prepared;
      yield* fixture.attachReference(draft.id, { fileRole: 'accessory', key: 'shoes', purpose: 'Use these shoes' });
      yield* fixture.tool('compose_update', { draftId: draft.id, prompt: `${CAPTION} Outfit from <ref_image_2>; shoes from <ref_image_3>.` });
      yield* fixture.tool('compose_generate', ref);
      expect((yield* latestSubmission(fixture)).images).toStrictEqual([fixture.images.scene, fixture.images.person, fixture.images.outfit, fixture.images.accessory]);
    });
  });

  it.effect('explains the named optional reference in the assembled prompt', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* prepared;
      yield* fixture.tool('compose_generate', ref);
      expect((yield* latestSubmission(fixture)).prompt).toMatch(/Use <ref_image_2> \(image 3\) for outfit: Use the clothing cut and fabric/u);
    });
  });

  it.effect('accepts a measured source box from an attached outfit image', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* prepared;
      const rows = [{ ...layout()[0], from: 'ref_image_2' }];
      yield* fixture.tool('compose_update', { boxes: rows, draftId: draft.id });
      yield* fixture.tool('compose_generate', ref);
      const { prompt } = yield* latestSubmission(fixture);
      const sentLayout = yield* Schema.decodeEffect(FluxPromptLayoutSchema)(Array.lastNonEmpty(String.split(prompt, '\n')));
      expect(sentLayout).toStrictEqual(rows);
    });
  });

  it.effect('rejects a box that names an unattached reference', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* prepared;
      expect((yield* fixture.toolError('compose_update', { boxes: [{ ...layout()[0], from: 'ref_image_3' }], draftId: draft.id })).message).toBe('Box references must match an attached image in the draft referenceMap');
    });
  });

  it.effect('shows optional-reference contributions in the version detail prompt', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed;
      const response = yield* fixture.get(generationPath('results', ref));
      const page = yield* responseText(response);
      expect(page).toMatch(/for outfit: Use the clothing cut and fabric/u);
    });
  });

  it.effect('rejects an optional reference with undersized dimensions', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const draft = yield* fixture.draftWithImages;
      fixture.replaceImage('outfit', png({ width: 128 }));
      expect((yield* fixture.toolError('compose_attach_image', upload(draft.id))).message).toBe('Images must be at least 256×256 and at most 16 megapixels');
    });
  });

  it.effect('starts a fresh-version draft from the generation’s optional reference snapshots', () => {
    return Effect.gen(function* () {
      const context = yield* completed;
      yield* context.fixture.attachReference(context.draft.id, { fileRole: 'accessory', key: 'outfit', purpose: 'A replacement outfit' });
      const child = yield* freshVersion(context);
      expect(referencePurposes(child)).toStrictEqual([['outfit', 'Use the clothing cut and fabric']]);
    });
  });

  it.effect('sends snapshotted outfit bytes in a fresh-version generation', () => {
    return Effect.gen(function* () {
      const context = yield* completed;
      const child = yield* freshVersion(context);
      yield* context.fixture.tool('compose_update', { draftId: child.id, prompt: `${CAPTION} Use the outfit in <ref_image_2> with a new pose.` });
      yield* context.fixture.tool('compose_generate', { draftId: child.id, requestId: 'fresh-outfit' });
      const submission = yield* latestSubmission(context.fixture);
      expect(Array.get(submission.images, 2)).toStrictEqual(Option.some(context.fixture.images.outfit));
    });
  });

  it.effect('does not claim a paid request when a stored optional image is missing', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* prepared;
      const read = yield* fixture.tool('compose_read', { draftId: draft.id });
      const outfit = yield* Effect.fromOption(Array.head(read.references));
      yield* removeStored(fixture.bucket, imageKey(outfit.id));
      yield* fixture.call('compose_generate', ref);
      expect(isStored(fixture.bucket, jobKey(ref))).toBe(false);
    });
  });

  it.effect('sends only the scene and person for a draft without optional references', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.submitted;
      expect((yield* latestSubmission(fixture)).images).toHaveLength(2);
    });
  });
});
