import { Array, Function, Number, Option, pipe, Predicate, String } from 'effect';

import { type EchoEffect, ECHOES, type ScreenEffect } from '#src/shared/model/screen-effect.ts';
import type { ScreenLayer, ScreenOverride } from '#src/shared/model/screen-layer.ts';
import { MOST_PICTURES } from '#src/shared/model/screen-lists.ts';

/**
 * How many pictures a split draws of a layer: one for each of a screen's colours.
 */
const SPLIT_PARTS = 3;

/**
 * Whether an effect is an echo.
 */
const isEcho = (effect: ScreenEffect): effect is typeof EchoEffect.Type => {
  return effect.kind === 'echo';
};

/**
 * Whether an effect is a split.
 */
const isSplit = ({ kind }: ScreenEffect) => {
  return kind === 'split';
};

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

  return Array.reduce<number, number>([...(count.values ?? []), ...steps], 0, Number.max);
};

/**
 * How many pictures a layer with some effects draws. Of two echoes the later is drawn.
 */
const picturesWith = (effects: readonly ScreenEffect[]) => {
  const echoes = Option.match(Array.findLast(effects, isEcho), {
    onNone: Function.constant(1),
    onSome: highestCount,
  });

  if (Array.some(effects, isSplit)) {
    return echoes * SPLIT_PARTS;
  }

  return echoes;
};

/**
 * The effects a layer shows with, those of the first override of its name in place of its own where that lists any.
 */
const shownEffects = ({ effects = [], name }: ScreenLayer, overrides: readonly ScreenOverride[]) => {
  return pipe(
    Array.findFirst(overrides, (override) => {
      return String.toLowerCase(override.name) === String.toLowerCase(name);
    }),
    Option.flatMap((override) => {
      return Option.fromUndefinedOr(override.effects);
    }),
    Option.filter(Array.isReadonlyArrayNonEmpty),
    Option.getOrElse(Function.constant(effects)),
  );
};

/**
 * Whether the layers of a picture draw no more than the stage has time for, a use's overrides laid over them, or why
 * not. A layer draws one picture, times its echoes, times three where it is split, whether the effect shows (`wet`) or
 * not.
 */
export const picturesRefusal = (layers: readonly ScreenLayer[], overrides: readonly ScreenOverride[] = []) => {
  const pictures = Number.sumAll(
    Array.map(layers, (layer) => {
      return picturesWith(shownEffects(layer, overrides));
    }),
  );

  if (pictures <= MOST_PICTURES) {
    return true;
  }

  return {
    issue: `the layers draw ${pictures} pictures, and may draw ${MOST_PICTURES}: one for each layer, times its echoes, times three where it is split`,
    path: ['layers'],
  };
};
