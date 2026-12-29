import { Array, Function, Number, Option, pipe, Predicate, String } from 'effect';

import { type EchoEffect, ECHOES, ScreenEffect } from '#src/shared/model/screen-effect.ts';
import type { ScreenLayer, ScreenOverride } from '#src/shared/model/screen-layer.ts';
import { MOST_PICTURES } from '#src/shared/model/screen-lists.ts';
import type { ScreenMask, ScreenMaskChange } from '#src/shared/model/screen-mask.ts';

/**
 * How many pictures a layer whose colours are parted draws: one for each of a screen's colours.
 */
const COLOUR_PARTS = 3;

/**
 * How many places the colour of a posterised layer is asked for at: its
 * own and two beside it, which say how wide the edge between two steps is.
 */
const STEP_PLACES = 3;

/**
 * Whether an effect is an echo.
 */
const isEcho = ScreenEffect.isAnyOf(['echo']);

/**
 * Whether an effect parts a layer's colours.
 */
const isParting = ScreenEffect.isAnyOf(['glitch', 'split']);

/**
 * Whether an effect cuts a layer's light into steps.
 */
const isPosterise = ScreenEffect.isAnyOf(['posterise']);

/**
 * The most pictures an echo lays over one another: its value, or the highest step of its phaser.
 */
const highestCount = ({ count = ECHOES }: typeof EchoEffect.Type): number => {
  if (Predicate.isNumber(count)) {
    return count;
  }

  const steps = Array.map(count.phaser?.steps ?? [], ({ value }) => {
    return value;
  });

  return Number.ReducerMax.combineAll([...(count.values ?? []), ...steps]);
};

/**
 * How many pictures some effects lay over one another. Of two echoes the later is drawn.
 */
const echoesOf = (effects: readonly ScreenEffect[]) => {
  return Option.match(Array.findLast(effects, isEcho), {
    onNone: Function.constant(1),
    onSome: highestCount,
  });
};

/**
 * How many pictures a layer with some effects draws. Several that
 * part its colours, or several that posterise it, count once.
 */
const picturesWith = (effects: readonly ScreenEffect[]) => {
  const parts = Array.some(effects, isParting) ? COLOUR_PARTS : 1;
  const places = Array.some(effects, isPosterise) ? STEP_PLACES : 1;

  return echoesOf(effects) * parts * places;
};

/**
 * The effects a layer or its mask shows with: an override's in place of its own where that lists any.
 */
const shownEffects = (own: readonly ScreenEffect[] = [], changed: readonly ScreenEffect[] = []) => {
  if (Array.isReadonlyArrayNonEmpty(changed)) {
    return changed;
  }

  return own;
};

/**
 * How many pictures the mask of a layer draws, an override's laid over it: none where
 * neither names a drawing. A glitch parts nothing of a mask, which has no colours.
 */
const maskPictures = (own?: ScreenMask, changed?: ScreenMaskChange) => {
  if (Predicate.isUndefined(changed?.drawing ?? own?.drawing)) {
    return 0;
  }

  return echoesOf(shownEffects(own?.effects, changed?.effects));
};

/**
 * How many pictures a layer draws with its mask, the first override of its name laid over it.
 */
const layerPictures = ({ effects, mask, name }: ScreenLayer, overrides: readonly ScreenOverride[]) => {
  const override = pipe(
    Array.findFirst(overrides, (candidate) => {
      return String.toLowerCase(candidate.name) === String.toLowerCase(name);
    }),
    Option.getOrUndefined,
  );

  return picturesWith(shownEffects(effects, override?.effects)) + maskPictures(mask, override?.mask);
};

/**
 * Whether the layers of a picture draw no more than the stage has time for, a use's overrides laid over them, or why
 * not. A layer draws one picture, times its echoes, times three where a split or a glitch parts its colours and times
 * three where it is posterised, whether the effect shows (`wet`) or not, and its mask one more, times its own echoes. A
 * drawing takes as many pictures as its lines and surfaces need, which only the stage knows, so it counts as the one it
 * takes at least and the stage may refuse what the client lets through.
 */
export const picturesRefusal = (layers: readonly ScreenLayer[], overrides: readonly ScreenOverride[] = []) => {
  const pictures = Number.sumAll(
    Array.map(layers, (layer) => {
      return layerPictures(layer, overrides);
    }),
  );

  if (pictures <= MOST_PICTURES) {
    return true;
  }

  return {
    issue: `the layers draw ${pictures} pictures, and may draw ${MOST_PICTURES}: one for each layer, more for a drawing, times its echoes, times three where a split or a glitch parts its colours, times three where a posterise cuts its light into steps, and one or more for a mask, times its echoes. Take out a layer, a mask, an echo, a split, a glitch or a posterise, or lower the count of an echo`,
    path: ['layers'],
  };
};
