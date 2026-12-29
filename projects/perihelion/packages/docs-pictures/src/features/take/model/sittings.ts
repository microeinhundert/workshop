import { Array, Function, Option, Record, type Schema, Struct } from 'effect';

import type { StageRecipe } from '#src/features/recipes/model/recipe.ts';

/**
 * A picture of the stage to take: its name, its recipe and the bodies of its requests.
 */
export interface StagePicture {
  readonly bodies: readonly Schema.Json[];
  readonly name: string;
  readonly recipe: StageRecipe;
}

/**
 * One run of `unreal:sitting`: the flags that hold for all its pictures, and its plan.
 */
export interface Sitting {
  readonly flags: readonly string[];
  readonly plan: Schema.Json;
}

/**
 * The most pictures `unreal:sitting` takes in one run.
 */
const MOST_PICTURES = 50;

/**
 * The name the capture of a picture has in the stage's folder.
 */
export const captureName = (name: string) => {
  return `docs_${name}`;
};

/**
 * The flags that hold for a whole run: the size, and the camera where one is placed by hand.
 */
const runFlags = ({ camera, resolution }: StageRecipe): readonly string[] => {
  const placed = Option.match(Option.fromUndefinedOr(camera), {
    onNone: Function.constant<readonly string[]>([]),
    onSome: (byHand) => {
      return [`--camera=${byHand.camera}`, `--target=${byHand.target}`, `--focal-length=${byHand.focalLength}`];
    },
  });

  return [`--resolution=${resolution}`, ...placed];
};

/**
 * A picture as the plan of a sitting names it.
 */
const planned = ({ bodies, name, recipe }: StagePicture): Schema.Json => {
  const played = Option.match(Option.fromUndefinedOr(recipe.playedFrom), {
    onNone: Function.constant({}),
    onSome: (playedFrom) => {
      return {
        playedFrom,
      };
    },
  });

  return {
    name: captureName(name),
    requests: bodies,
    ...Struct.pick(recipe, ['seconds', 'view', 'zoom']),
    ...played,
  };
};

/**
 * The runs that take the given pictures, as few as their sizes and cameras allow.
 */
export const sittingsOf = (pictures: readonly StagePicture[]): readonly Sitting[] => {
  const groups = Array.groupBy(pictures, ({ recipe }) => {
    return Array.join(runFlags(recipe), ' ');
  });

  return Array.flatMap(Record.values(groups), (group) => {
    return Array.map(Array.chunksOf(group, MOST_PICTURES), (chunk) => {
      return {
        flags: runFlags(chunk[0].recipe),
        plan: {
          pictures: Array.map(chunk, planned),
        },
      };
    });
  });
};
