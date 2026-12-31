import {
  ColourPreset,
  FixtureEntry,
  FixtureGroup,
  FlownEntry,
  LaserBank,
  LaserEntry,
  LightColour,
  PixelLineEntry,
  RailEntry,
  ScreenCrossingKind,
  ScreenDrawing,
  ScreenPreset,
  ScreenSurfaces,
  ScreenUse,
  SelectionOrder,
  StrobeEntry,
} from '@microeinhundert/perihelion-remote-control';
import type { StageStruct } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Schema } from 'effect';

import { Music } from '#src/shared/model/music.ts';
import { Score, scoreWith } from '#src/shared/model/score.ts';

/**
 * The music of a Track, for the reference of its fields (`requireStageFields`).
 */
export const MUSIC_STRUCT: StageStruct = {
  client: Schema.toType(Music),
  wire: Music,
};

/**
 * A Score, for the reference of its fields (`requireStageFields`): what the Stage reads
 * beside the same Score built of the client's schemas, whose fields say what they are.
 */
export const SCORE_STRUCT: StageStruct = {
  client: Schema.toType(
    scoreWith({
      colourPreset: ColourPreset,
      crossingKind: ScreenCrossingKind,
      drawing: ScreenDrawing,
      fixtureEntry: FixtureEntry,
      fixtureGroup: FixtureGroup,
      flownEntry: FlownEntry,
      laserBank: LaserBank,
      laserEntry: LaserEntry,
      lightColour: LightColour,
      pixelLineEntry: PixelLineEntry,
      railEntry: RailEntry,
      screenPreset: ScreenPreset,
      screenUse: ScreenUse,
      selectionOrder: SelectionOrder,
      strobeEntry: StrobeEntry,
      surfaces: ScreenSurfaces,
    }),
  ),
  wire: Score,
};
