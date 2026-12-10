import { Predicate, Schema } from 'effect';

import type { ImageReference } from '#src/shared/model/images.ts';

/**
 * What a scene's attribution shows beside the draft, the results and their downloads: the credit line, the page of the
 * photograph and, when the scene's licence asks for adaptations to be shared alike, the warning that the composite
 * carries that obligation.
 */
export const SceneCreditSchema = Schema.Struct({
  attribution: Schema.String,
  sourceUrl: Schema.String,
  warning: Schema.optionalKey(Schema.String),
}).annotate({
  identifier: 'SceneCredit',
});

/**
 * What a scene's attribution shows, as {@link SceneCreditSchema} decodes it.
 */
export type SceneCredit = typeof SceneCreditSchema.Type;

/**
 * The view field that carries a scene's credit, present only for a scene that came from a snapshot.
 */
export interface SceneCreditField {
  readonly sceneCredit?: SceneCredit;
}

/**
 * The warning a share-alike scene shows.
 */
const SHARE_ALIKE_WARNING = 'This scene is under a share-alike licence, so the composite carries share-alike obligations: share it under the same licence and credit the scene as above.';

/**
 * The view field of an image's credit: the credit of the snapshot the image came from, and nothing for an image that
 * came from anywhere else or is absent.
 */
export const sceneCreditField = (scene: ImageReference | undefined): SceneCreditField => {
  const provenance = scene?.provenance;

  if (Predicate.isUndefined(provenance)) {
    return {};
  }

  if (provenance.shareAlike) {
    return {
      sceneCredit: {
        attribution: provenance.attribution,
        sourceUrl: provenance.sourceUrl,
        warning: SHARE_ALIKE_WARNING,
      },
    };
  }

  return {
    sceneCredit: {
      attribution: provenance.attribution,
      sourceUrl: provenance.sourceUrl,
    },
  };
};
