import {
  WireColourPreset,
  WireFixtureEntry,
  WireFixtureGroup,
  WireFlownEntry,
  WireLaserBank,
  WireLaserEntry,
  WireLightColour,
  WirePixelLineEntry,
  WireRailEntry,
  WireScreenCrossingKind,
  WireScreenDrawing,
  WireScreenPreset,
  WireScreenSurfaces,
  WireScreenUse,
  WireSelectionOrder,
  WireStrobeEntry,
} from '@microeinhundert/perihelion-remote-control/stage-json';

import type { ScoreParts } from '#src/shared/model/score-parts.ts';

/**
 * What a Score takes from the client, as the Stage reads it.
 */
export const STAGE_PARTS: ScoreParts = {
  colourPreset: WireColourPreset,
  crossingKind: WireScreenCrossingKind,
  drawing: WireScreenDrawing,
  fixtureEntry: WireFixtureEntry,
  fixtureGroup: WireFixtureGroup,
  flownEntry: WireFlownEntry,
  laserBank: WireLaserBank,
  laserEntry: WireLaserEntry,
  lightColour: WireLightColour,
  pixelLineEntry: WirePixelLineEntry,
  railEntry: WireRailEntry,
  screenPreset: WireScreenPreset,
  screenUse: WireScreenUse,
  selectionOrder: WireSelectionOrder,
  strobeEntry: WireStrobeEntry,
  surfaces: WireScreenSurfaces,
};
