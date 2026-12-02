import { Context } from 'effect';

import type { BoundingBox } from '#src/features/drafts/model/bounding-box.ts';
import type { Operation } from '#src/shared/model/operation.ts';

/**
 * Port that blurs the face of the scene person a generation replaces, so the provider must take the face from the
 * person image instead of keeping the scene person's.
 */
export interface SceneFaceMasking {
  readonly blur: (scene: Uint8Array, faceBox: BoundingBox) => Operation<Uint8Array>;
}

/**
 * The scene face masking service the generation submission depends on.
 */
export class SceneFaceMask extends Context.Service<SceneFaceMask, SceneFaceMasking>()('@microeinhundert/studio-site/features/generations/model/scene-face-mask/SceneFaceMask') {}
