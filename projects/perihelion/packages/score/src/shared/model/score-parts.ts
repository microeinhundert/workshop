import type {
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
import type { Schema } from 'effect';

/**
 * What a Score takes from the client: the entries its Clips hold, the presets it brings and the names of the groups
 * its Lanes play. The client has each in two forms, as the Stage reads it and with the words that describe its fields,
 * and a Score is built of either: of the first to be read and written, of the second for the reference of its fields.
 */
export interface ScoreParts {
  readonly colourPreset: Schema.Codec<ColourPreset, unknown>;
  readonly crossingKind: Schema.Codec<ScreenCrossingKind, unknown>;
  readonly drawing: Schema.Codec<ScreenDrawing, unknown>;
  readonly fixtureEntry: Schema.Codec<FixtureEntry, unknown>;
  readonly fixtureGroup: Schema.Codec<FixtureGroup, unknown>;
  readonly flownEntry: Schema.Codec<typeof FlownEntry.Type, unknown>;
  readonly laserBank: Schema.Codec<LaserBank, unknown>;
  readonly laserEntry: Schema.Codec<LaserEntry, unknown>;
  readonly lightColour: Schema.Codec<LightColour, unknown>;
  readonly pixelLineEntry: Schema.Codec<PixelLineEntry, unknown>;
  readonly railEntry: Schema.Codec<typeof RailEntry.Type, unknown>;
  readonly screenPreset: Schema.Codec<ScreenPreset, unknown>;
  readonly screenUse: Schema.Codec<ScreenUse, unknown>;
  readonly selectionOrder: Schema.Codec<SelectionOrder, unknown>;
  readonly strobeEntry: Schema.Codec<StrobeEntry, unknown>;
  readonly surfaces: Schema.Codec<ScreenSurfaces, unknown>;
}
