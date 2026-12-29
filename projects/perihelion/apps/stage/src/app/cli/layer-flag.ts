// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { MOST_LAYERS, ScreenGenerator, ScreenLayer } from '@microeinhundert/perihelion-remote-control';
import { Array } from 'effect';
import { Flag } from 'effect/cli';

import { jsonFlag } from '#src/app/cli/json-flag.ts';

/**
 * What the flag's help says: a layer in JSON, and every generator that can draw one.
 */
const DESCRIPTION = Array.join(
  ['A layer of the picture as JSON: its name, what draws it and any of its fields ({"name": "Rings", "generator": "rings", "count": 6}); repeatable, 1 to 4, the lowest first. A generator is one of', Array.join(ScreenGenerator.literals, ', ')],
  ' ',
);

/**
 * The layers of a picture, one a flag: as few as the command takes, and as many as a picture has at most.
 */
export const layerFlag = (least: number) => {
  return jsonFlag('layer', ScreenLayer).pipe(Flag.between(least, MOST_LAYERS), Flag.withDescription(DESCRIPTION));
};
