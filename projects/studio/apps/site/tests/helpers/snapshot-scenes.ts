import type { SnapshotDetail } from '@microeinhundert/studio-image-search';
import { answerAlways } from '@microeinhundert/test-kit';
import { Effect, Option, Stream } from 'effect';

import type { Studio } from '#src/app/lib/studio-service.ts';
import type { SnapshotSceneRequest } from '#src/features/snapshots/model/snapshot-scene-request.ts';
import type { DraftId } from '#src/shared/model/identifiers.ts';
import { generationRef } from '#tests/helpers/addresses.ts';
import { ApplicationFixture } from '#tests/helpers/application-fixture.ts';
import { WALK_THROUGH_ANSWERS } from '#tests/helpers/composition-answers.ts';
import { CAPTION, layout } from '#tests/helpers/draft-inputs.ts';
import { checkGeneration } from '#tests/helpers/generation-checks.ts';
import { commonsSnapshotDetail } from '#tests/helpers/snapshot-fixtures.ts';

/**
 * A photograph under CC BY 4.0 that passes the rights of both licence modes.
 */
export const CC_BY: SnapshotDetail = {
  ...commonsSnapshotDetail(1),
  licence: {
    kind: 'cc-by',
    name: 'CC BY 4.0',
    url: 'https://creativecommons.org/licenses/by/4.0/',
  },
  restrictions: [],
};

/**
 * A photograph under CC BY-SA 4.0, whose licence asks for adaptations to be shared alike.
 */
export const CC_BY_SA: SnapshotDetail = {
  ...CC_BY,
  licence: {
    kind: 'cc-by-sa',
    name: 'CC BY-SA 4.0',
    url: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
};

/**
 * A photograph under CC BY-NC 4.0, which only the noncommercial licence mode accepts.
 */
export const CC_BY_NC: SnapshotDetail = {
  ...CC_BY,
  licence: {
    kind: 'cc-by-nc',
    name: 'CC BY-NC 4.0',
    url: 'https://creativecommons.org/licenses/by-nc/4.0/',
  },
};

/**
 * Scripts the provider to hold the given detail and to deliver the fixture's image as a PNG original.
 */
export const providerHolds = Effect.fnUntraced(function* (detail: SnapshotDetail) {
  const { bytes, ports } = yield* ApplicationFixture;

  answerAlways(ports.snapshotDetail, () => {
    return Effect.succeed(detail);
  });
  answerAlways(ports.snapshotFile, () => {
    return Effect.succeed({
      body: Stream.make(bytes),
      mediaType: 'image/png',
      size: Option.some(bytes.byteLength),
    });
  });

  return ports;
});

/**
 * Scripts the provider to hold the given detail and to deliver the given body as a PNG original of the given declared
 * size.
 */
export const providerDelivers = Effect.fnUntraced(function* (detail: SnapshotDetail, body: Stream.Stream<Uint8Array>, size: Option.Option<number>) {
  const { ports } = yield* ApplicationFixture;

  answerAlways(ports.snapshotDetail, () => {
    return Effect.succeed(detail);
  });
  answerAlways(ports.snapshotFile, () => {
    return Effect.succeed({
      body,
      mediaType: 'image/png',
      size,
    });
  });

  return ports;
});

/**
 * A request to attach the given snapshot as the scene of the draft, under the commercial licence mode.
 */
export const sceneOf = (draftId: DraftId, snapshotId: string): SnapshotSceneRequest => {
  return {
    draftId,
    licenceMode: 'commercial',
    snapshotId,
  };
};

/**
 * Attaches the person and a layout to a draft whose scene is already set, and submits and completes its generation.
 */
export const completedFrom = Effect.fn('completedFrom')(function* (studio: Studio, draftId: DraftId) {
  const ref = generationRef(draftId, 'request-1');

  yield* studio.attachImage({
    draftId,
    file: {},
    purpose: '',
    role: 'person',
  });
  yield* studio.update({
    answers: WALK_THROUGH_ANSWERS,
    boxes: layout(),
    draftId,
    prompt: CAPTION,
  });
  yield* studio.generate(ref);
  yield* checkGeneration(studio, ref);

  return ref;
});
