import type { StageView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import type { Schema } from 'effect';

/**
 * A request a picture's stage is sent: an example the docs show.
 */
export interface RecipeRequest {
  /**
   * The path of the example below the docs' `examples/`.
   */
  readonly example: string;
  /**
   * What the picture's own request sets in the `Parameters` of each
   * entry of the example; one of `null` leaves that parameter out.
   */
  readonly parameters?: Schema.JsonObject;
}

/**
 * A camera placed by hand, as the flags of `unreal:sitting` take it: points in the stage plan's metres.
 */
export interface RecipeCamera {
  readonly camera: string;
  readonly focalLength: number;
  readonly target: string;
}

/**
 * A picture of the Show as it plays by itself, in a run of its own that starts at its second. A sitting would jump
 * there: the limit on flicker then holds back a strobe that strikes, and what was fired burns out in the held Show.
 */
export interface ShowRecipe {
  readonly kind: 'show';
  readonly resolution: string;
  /**
   * The example of `unreal:examples` whose Score plays, by its name, the built-in Show where it is absent.
   */
  readonly score?: string;
  readonly seconds: number;
  readonly view: StageView;
  readonly width: number;
}

/**
 * A picture of the stage, held at a second of the Show once it was sent its requests.
 */
export interface StageRecipe {
  readonly camera?: RecipeCamera;
  readonly kind: 'stage';
  /**
   * The second the Show plays into the picture from: a device that has fired burns on in a held Show.
   */
  readonly playedFrom?: number;
  readonly requests: readonly RecipeRequest[];
  readonly resolution: string;
  readonly seconds: number;
  readonly view: StageView;
  readonly width: number;
  readonly zoom: number;
}

/**
 * A picture of the flash warning over the first moment of the Show, in a window of its own size.
 */
export interface WarningRecipe {
  readonly kind: 'warning';
  /**
   * The moment of the warning, as `--warning` of `unreal:capture` takes it.
   */
  readonly moment: string;
  readonly resolution: string;
  readonly seconds: number;
  readonly view: StageView;
  readonly width: number;
}

/**
 * A picture of a moment of the Opening, held with an artist's name on the LED wall.
 */
export interface OpeningRecipe {
  readonly artist: string;
  readonly kind: 'opening';
  readonly resolution: string;
  /**
   * The second of the Opening, as `--opening` of `unreal:capture` takes it.
   */
  readonly seconds: number;
  readonly view: StageView;
  readonly width: number;
}

/**
 * A picture cut out of another one's capture.
 */
interface CutRecipe {
  readonly from: string;
  readonly height: number;
  readonly kind: 'cut';
  readonly width: number;
}

/**
 * How a picture of the docs is made.
 */
export type Recipe = CutRecipe | OpeningRecipe | ShowRecipe | StageRecipe | WarningRecipe;

/**
 * The recipes of some pictures, by the names of their files.
 */
export type Recipes = { readonly [Name in string]: Recipe };

/**
 * The name of the picture whose capture a picture is made from: its own, or that of the one it is cut from.
 */
export const capturedAs = (name: string, recipe: Recipe) => {
  if (recipe.kind !== 'cut') {
    return name;
  }

  return recipe.from;
};
