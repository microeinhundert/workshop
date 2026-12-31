import { assert, layer } from '@effect/vitest';
import { Array, Effect, String } from 'effect';

import { STAGE_API_VERSION } from '#src/shared/model/stage-api.ts';
import { type Change, changed, requireCountDifferences, requireEnumDifferences, requireRangeDifferences, requireWholeDifferences } from '#tests/helpers/stage-drift.ts';
import { StageCpp } from '#tests/helpers/stage-sources.ts';

/**
 * The colours the guard declares, by their paths.
 */
const COLOURS = [
  'SetShow.Command.Palette.Primary',
  'SetShow.Command.Palette.Secondary',
  'SetShow.Command.Cue.Cue.Gel',
  'SetShow.Command.Screens.Primary',
  'SetShow.Command.Screens.Secondary',
  'SetFixtures.Command.Fixtures[].Parameters.Color.Values[]',
  'SetFixtures.Command.Fixtures[].Parameters.Color.Phaser.Steps[].Value',
  'SetLasers.Command.Lasers[].Parameters.Color.Values[]',
  'SetLasers.Command.Lasers[].Parameters.Color.Phaser.Steps[].Value',
  'SetStrobes.Command.Strobes[].Parameters.Color',
  'SetPixelLines.Command.Lines[].Parameters.Color',
  'SetPixelLines.Command.Lines[].Parameters.SecondColor',
  'SetScreens.Command.Uses[].Layers[].Palette[]',
  'SetScreens.Command.Uses[].Overrides[].Palette[]',
  'SetScreenPresets.Command.Presets[].Layers[].Palette[]',
  'SetScreens.Command.Uses[].Layers[].Elements[].Color',
  'SetScreens.Command.Uses[].Overrides[].Elements[].Color',
  'SetScreenPresets.Command.Presets[].Layers[].Elements[].Color',
  'SetColorPresets.Command.Presets[].Color',
];

/**
 * Where a command holds the parameters of a layer of the screens, by their paths.
 */
const LAYER_PLACES = ['SetScreens.Command.Uses[].Layers[]', 'SetScreens.Command.Uses[].Overrides[]', 'SetScreenPresets.Command.Presets[].Layers[]'];

/**
 * A change of the guard's ranges as a change of the stage would
 * make it, what it changes and the differences the check reads.
 */
interface RangeChange {
  readonly change: Change;
  readonly differences: readonly string[];
  readonly what: string;
}

/**
 * Changes of the guard's ranges, each a test of its own, since each has the whole guard read anew.
 */
const RANGE_CHANGES: readonly RangeChange[] = [
  {
    change: {
      file: 'commandRanges',
      from: 'FastestTempo = 300.0',
      to: 'FastestTempo = 400.0',
    },
    differences: ['SetShow.Command.Clock.Tempo: the stage takes 0 to 400, the client 0 to 300'],
    what: 'changed constant',
  },
  {
    change: {
      file: 'personality',
      from: '.FramingTurn = 60.0',
      to: '.FramingTurn = 50.0',
    },
    differences: [
      'SetFixtures.Command.Fixtures[].Parameters.FramingRotation.Values[]: the stage takes -50 to 50, the client -60 to 60',
      'SetFixtures.Command.Fixtures[].Parameters.FramingRotation.Phaser.Steps[].Value: the stage takes -50 to 50, the client -60 to 60',
      'SetFixtures.Command.Fixtures[].Parameters.FramingRotation.Swing.Steps[].Value: the stage takes -100 to 100, the client -120 to 120',
    ],
    what: 'changed personality of the moving head',
  },
  {
    change: {
      file: 'commandRanges',
      from: 'Ranged(TEXT("SetShow.Command.Clock.Pulse"), 0.0, 1.0)',
      to: 'Ranged(TEXT("SetShow.Command.Clock.Pulse"), 0.0, 1.0)); Table.Add(Ranged(TEXT("SetShow.Command.Clock.Swing"), 0.0, 1.0)',
    },
    differences: ['SetShow.Command.Clock.Swing: the stage takes 0 to 1, the client no field'],
    what: 'new field',
  },
  {
    change: {
      file: 'commandRanges',
      from: 'TEXT("SetShow.Command.Clock.Pulse")',
      to: 'TEXT("SetShow.Command.Clock.Swing")',
    },
    differences: ['SetShow.Command.Clock.Swing: the stage takes 0 to 1, the client no field', 'SetShow.Command.Clock.Pulse: the stage takes any number, the client 0 to 1'],
    what: 'field under another name',
  },
  {
    change: {
      file: 'commandRanges',
      from: 'Ranged(TEXT("SetShow.Command.Screens.WallLevel"), 0.0, 1.0)',
      to: 'Wrapped(TEXT("SetShow.Command.Screens.WallLevel"))',
    },
    differences: ['SetShow.Command.Screens.WallLevel: the stage takes any number, the client 0 to 1'],
    what: 'range taken away',
  },
  {
    change: {
      file: 'commandRanges',
      from: 'Ranged(TEXT("SetShow.Command.Screens.WallLevel"), 0.0, 1.0)',
      to: 'Digest(TEXT("SetShow.Command.Screens.WallLevel"))',
    },
    differences: ['SetShow.Command.Screens.WallLevel: the stage takes a text, a SHA-256 in small hexadecimal digits, the client 0 to 1'],
    what: 'digest in place of a number',
  },
  {
    change: {
      file: 'commandRanges',
      from: 'Table.Add(Ranged(Path + Channel, 0.0, 1.0));',
      to: 'Table.Add(Ranged(Path + Channel, 0.0, 2.0));',
    },
    differences: Array.cartesianWith(COLOURS, ['R', 'G', 'B'], (colour, channel) => {
      return `${colour}.${channel}: the stage takes 0 to 2, the client 0 to 1`;
    }),
    what: 'wider bound of the colours',
  },
  {
    change: {
      file: 'commandRanges',
      from: 'RangedOrOff(Path + TEXT(".Effects[].Beats"), ShortestCycle, LongestCycle)',
      to: 'Ranged(Path + TEXT(".Effects[].Beats"), ShortestCycle, LongestCycle)',
    },
    differences: Array.cartesianWith(LAYER_PLACES, ['Effects', 'Mask.Effects'], (place, effects) => {
      return `${place}.${effects}[].Beats: the stage takes 0.25 to 192, the client 0, or 0.25 to 192`;
    }),
    what: '0 beside a range taken away',
  },
  {
    change: {
      file: 'svgLimits',
      from: 'Characters = 256 * 1024',
      to: 'Characters = 128 * 1024',
    },
    differences: ['SetScreenDrawings.Command.Drawings[].Svg: the stage takes a text of 1 to 131072 characters, the client a text of 1 to 262144 characters'],
    what: 'halved length of a text',
  },
];

/**
 * Changes of the types of the commands' fields: an integer into
 * a fraction, a fraction into an integer, and a field renamed.
 */
const TYPE_CHANGES: readonly Change[] = [
  { file: 'commandStructs', from: 'TOptional<int32> Segments;', to: 'TOptional<double> Segments;' },
  { file: 'commandStructs', from: 'TOptional<double> Plates;', to: 'TOptional<int32> Plates;' },
  { file: 'commandStructs', from: 'TOptional<double> PhraseBeat;', to: 'TOptional<double> BeatOfPhrase;' },
];

/**
 * The Apron's size grown by one head.
 */
const GROWN_APRON: Change = {
  file: 'showFrame',
  from: '{55, 65,',
  to: '{56, 65,',
};

layer(StageCpp.layer)('The drift check against a changed stage', (it) => {
  it.effect.each(RANGE_CHANGES)('reads a $what as a difference', ({ change, differences }) => {
    return Effect.gen(function* () {
      const { sources } = yield* StageCpp;
      const read = yield* Effect.fromResult(requireRangeDifferences(changed(sources, change)));

      assert.deepStrictEqual(read.differences, differences);
    });
  });

  it.effect('reads a group grown by a head as a difference of its size and of the Fixtures', () => {
    return Effect.gen(function* () {
      const { sources } = yield* StageCpp;
      const differences = yield* Effect.fromResult(requireCountDifferences(changed(sources, GROWN_APRON)));

      assert.deepStrictEqual(differences, ['FixtureGroupSizes: the stage 56, 65, 49, 26, 29, 48, 32, 48, 32, 114, the client 55, 65, 49, 26, 29, 48, 32, 48, 32, 114', 'FixtureCount: the stage 499, the client 498']);
    });
  });

  it.effect('reads an integer field that takes fractions, one that takes none any more and one renamed as differences', () => {
    return Effect.gen(function* () {
      const { sources } = yield* StageCpp;

      const differences = yield* Effect.forEach(
        TYPE_CHANGES,
        (change) => {
          return Effect.map(Effect.fromResult(requireWholeDifferences(changed(sources, change))), ({ differences: found }) => {
            return found;
          });
        },
        {
          concurrency: 1,
        },
      );

      assert.deepStrictEqual(differences, [
        ['SetStrobes.Command.Strobes[].Parameters.Segments: the stage takes fractions too, the client whole numbers alone'],
        ['SetStrobes.Command.Strobes[].Parameters.Plates: the stage takes whole numbers alone, the client fractions too'],
        ['SetShow.Command.Clock.PhraseBeat: the stage takes no number, the client fractions too'],
      ]);
    });
  });

  it.effect('reads another version of the stage’s API as a difference', () => {
    return Effect.gen(function* () {
      const { sources } = yield* StageCpp;

      const differences = yield* Effect.fromResult(
        requireCountDifferences(
          changed(sources, {
            file: 'stageActor',
            from: 'ApiVersion = ',
            to: 'ApiVersion = 1 + ',
          }),
        ),
      );

      assert.deepStrictEqual(differences, [`APerihelionStage::ApiVersion: the stage ${STAGE_API_VERSION + 1}, the client ${STAGE_API_VERSION}`]);
    });
  });

  it.effect('reads a renamed value of an enum as a difference', () => {
    return Effect.gen(function* () {
      const { headers } = yield* StageCpp;

      const renamed = Array.map(headers, (header) => {
        return String.replaceAll(header, 'GapColumns', 'Columns');
      });

      const differences = yield* Effect.fromResult(requireEnumDifferences(renamed));

      assert.deepStrictEqual(differences, [
        'SetFixtures.Command.Fixtures[].Group: the stage names Apron, RearTruss, Rails, Ladders, BackRow, FlownFront, FlownSecond, FlownThird, FlownRear, Columns, the client Apron, RearTruss, Rails, Ladders, BackRow, FlownFront, FlownSecond, FlownThird, FlownRear, GapColumns',
      ]);
    });
  });

  it.effect('reads a View’s display name changed alone, the name a command carries, as a difference that names the enumerator', () => {
    return Effect.gen(function* () {
      const { headers } = yield* StageCpp;

      const renamed = Array.map(headers, (header) => {
        return String.replace(header, 'DisplayName = "FrontRow"', 'DisplayName = "Barricade"');
      });

      const differences = yield* Effect.fromResult(requireEnumDifferences(renamed));

      assert.deepStrictEqual(differences, ['SetView.Command.View: the stage names Floor, InCrowd, Crane, Booth, Stage, Hall, Barricade (FrontRow), the client Floor, InCrowd, Crane, Booth, Stage, Hall, FrontRow']);
    });
  });
});
