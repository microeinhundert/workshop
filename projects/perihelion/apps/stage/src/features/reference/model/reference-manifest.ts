import { StageView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Schema } from 'effect';

import { Resolution } from '#src/shared/model/resolution.ts';

/**
 * One captured reference frame: the shot it shows (its file is `frames/<shot>.png`), its view and time, its size and
 * the WebGL renderer that drew it.
 */
export const ReferenceFrame = Schema.Struct({
  renderer: Schema.String,
  resolution: Resolution,
  seconds: Schema.Finite,
  shot: Schema.String,
  view: StageView,
});

/**
 * One captured reference frame.
 */
export type ReferenceFrame = typeof ReferenceFrame.Type;

/**
 * `Saved/Reference/manifest.json`: every reference frame captured so far, by shot name; a later capture of a shot
 * replaces its entry.
 */
export const ReferenceManifest = Schema.Struct({
  frames: Schema.Array(ReferenceFrame),
});

/**
 * The manifest of the reference frames.
 */
export type ReferenceManifest = typeof ReferenceManifest.Type;
