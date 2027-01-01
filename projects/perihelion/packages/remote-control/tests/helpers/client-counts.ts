import { Array, Duration } from 'effect';

import { FIXTURE_GROUP_SIZES, FixtureGroup } from '#src/shared/model/fixture-groups.ts';
import { FIXTURE_COUNT } from '#src/shared/model/fixtures-command.ts';
import { GAP_COLUMN_COUNT, LASER_COUNT } from '#src/shared/model/lasers-command.ts';
import { PIXEL_LINE_COUNT, PIXEL_LINE_METRES } from '#src/shared/model/pixel-lines-command.ts';
import { MOST_DRAWINGS, MOST_EFFECTS, MOST_ELEMENTS, MOST_LAYERS, MOST_OVERRIDES, MOST_PALETTE_COLOURS, MOST_PICTURES, MOST_STORED_DRAWINGS, PANEL_COUNT } from '#src/shared/model/screen-lists.ts';
import { LONGEST_SCORE, LONGEST_SHOW, MOST_TRACKS } from '#src/shared/model/show-limits.ts';
import { LONGEST_ARTIST_NAME, OPENING_LENGTH } from '#src/shared/model/show-start.ts';
import { STAGE_API_VERSION } from '#src/shared/model/stage-api.ts';
import { STROBE_COLUMN_COUNT, STROBE_COUNT, STROBE_ROW_COUNT } from '#src/shared/model/strobes-command.ts';

/**
 * A count the client keeps, by the name of the stage's constant that holds it.
 */
interface Count {
  readonly client: readonly number[];
  readonly name: string;
}

/**
 * The counts the client keeps of the stage's heads, Fixtures, projectors, gap columns, strobes,
 * pixel lines and LED panels, the most entries of the lists of the screens' content and the
 * most pictures its layers draw, the most drawings of a command and of the Desk, the longest
 * name of an artist, the Opening's length, the longest Score's and the longest Show's in
 * seconds, the most Tracks of a Show and the version of the stage's API.
 */
export const COUNTS: readonly Count[] = [
  {
    client: Array.map(FixtureGroup.literals, (group) => {
      return FIXTURE_GROUP_SIZES.get(group) ?? 0;
    }),
    name: 'FixtureGroupSizes',
  },
  {
    client: [FIXTURE_COUNT],
    name: 'FixtureCount',
  },
  {
    client: [LASER_COUNT],
    name: 'LaserProjectorCount',
  },
  {
    client: [GAP_COLUMN_COUNT],
    name: 'Backdrop::GapCount',
  },
  {
    client: [STROBE_COUNT],
    name: 'StrobeCount',
  },
  {
    client: [STROBE_ROW_COUNT],
    name: 'StrobeRowCount',
  },
  {
    client: [STROBE_COLUMN_COUNT],
    name: 'StrobeColumnCount',
  },
  {
    client: [PIXEL_LINE_COUNT],
    name: 'PixelLineCount',
  },
  {
    client: [PIXEL_LINE_METRES],
    name: 'PixelTubesPerLine',
  },
  {
    client: [MOST_LAYERS],
    name: 'ScreenLimits::MostLayers',
  },
  {
    client: [MOST_PALETTE_COLOURS],
    name: 'ScreenLimits::MostStops',
  },
  {
    client: [MOST_EFFECTS],
    name: 'ScreenLimits::MostEffects',
  },
  {
    client: [MOST_OVERRIDES],
    name: 'ScreenLimits::MostOverrides',
  },
  {
    client: [MOST_PICTURES],
    name: 'ScreenLimits::MostPictures',
  },
  {
    client: [MOST_ELEMENTS],
    name: 'ScreenLimits::MostElements',
  },
  {
    client: [MOST_DRAWINGS],
    name: 'ScreenLimits::MostDrawings',
  },
  {
    client: [MOST_STORED_DRAWINGS],
    name: 'FScreenDrawings::MostStored',
  },
  {
    client: [PANEL_COUNT],
    name: 'ScreenPanels::Count',
  },
  {
    client: [LONGEST_ARTIST_NAME],
    name: 'WallNames::Longest',
  },
  {
    client: [Duration.toSeconds(OPENING_LENGTH)],
    name: 'Opening::LengthSeconds',
  },
  {
    client: [LONGEST_SCORE],
    name: 'ScoreLimits::LongestScoreSeconds',
  },
  {
    client: [LONGEST_SHOW],
    name: 'ShowLimits::LongestShowSeconds',
  },
  {
    client: [MOST_TRACKS],
    name: 'ShowLimits::MostTracks',
  },
  {
    client: [STAGE_API_VERSION],
    name: 'APerihelionStage::ApiVersion',
  },
];
