import { Schema } from 'effect';

import { LEVEL } from '#src/shared/model/channel-measures.ts';
import { Level } from '#src/shared/model/desk-measures.ts';
import { pictureCountsOf, pictureNumbersOf } from '#src/shared/model/picture-channel.ts';
import {
  BAND_HEIGHT,
  BandHeight,
  BLOCK_SIZE,
  BlockSize,
  EchoCount,
  EFFECT_ANGLE,
  EFFECT_REACH,
  EffectDegrees,
  EffectReach,
  GLITCH_AMOUNT,
  GlitchAmount,
  LightSteps,
  PULSE_AMOUNT,
  PulseAmount,
  TWIRL_AMOUNT,
  TwirlDegrees,
  WARP_AMOUNT,
  WarpAmount,
} from '#src/shared/model/screen-effect-measures.ts';
import { CycleBeats, VariationSeed } from '#src/shared/model/screen-measures.ts';

/**
 * What the kind of an effect is to it.
 */
const KIND = 'What the effect does. The kind says which of the other fields the effect takes.';

/**
 * How much of an effect shows.
 */
const wet = pictureNumbersOf(LEVEL)
  .annotate({
    default: Level.make(1),
    description: 'How much of the effect shows: 0 leaves the layer as it was, 1 shows the effect alone.',
  })
  .pipe(Schema.optionalKey);

/**
 * Which variation of its noise an effect draws.
 */
const seed = VariationSeed.annotate({
  default: VariationSeed.make(0),
  description: 'Which variation it draws. Another number gives another one.',
}).pipe(Schema.optionalKey);

/**
 * Cuts a layer into square blocks of one colour each.
 */
export const PixelateEffect = Schema.Struct({
  kind: Schema.Literal('pixelate').annotate({
    description: KIND,
  }),
  size: pictureNumbersOf(BLOCK_SIZE)
    .annotate({
      default: BlockSize.make(0.1),
      description: 'How wide a block is, picture units.',
    })
    .pipe(Schema.optionalKey),
  wet,
});

/**
 * Winds a layer up about its centre.
 */
export const TwirlEffect = Schema.Struct({
  amount: pictureNumbersOf(TWIRL_AMOUNT)
    .annotate({
      default: TwirlDegrees.make(90),
      description: 'How far the centre is turned, degrees.',
    })
    .pipe(Schema.optionalKey),
  kind: Schema.Literal('twirl').annotate({
    description: KIND,
  }),
  size: pictureNumbersOf(EFFECT_REACH)
    .annotate({
      default: EffectReach.make(2),
      description: 'How far from the centre the turn has died out, picture units.',
    })
    .pipe(Schema.optionalKey),
  wet,
});

/**
 * Bends a layer with noise that flows.
 */
export const WarpEffect = Schema.Struct({
  amount: pictureNumbersOf(WARP_AMOUNT)
    .annotate({
      default: WarpAmount.make(0.3),
      description: 'How far a place is moved, picture units: half of this either way at most.',
    })
    .pipe(Schema.optionalKey),
  beats: CycleBeats.annotate({
    default: CycleBeats.make(16),
    description: 'How long the noise takes to flow once round, beats. 0 holds it still.',
  }).pipe(Schema.optionalKey),
  kind: Schema.Literal('warp').annotate({
    description: KIND,
  }),
  seed,
  size: pictureNumbersOf(EFFECT_REACH)
    .annotate({
      default: EffectReach.make(0.5),
      description: 'How wide the forms of the noise are, picture units.',
    })
    .pipe(Schema.optionalKey),
  wet,
});

/**
 * Lets bands of a layer jump aside.
 */
export const GlitchEffect = Schema.Struct({
  amount: pictureNumbersOf(GLITCH_AMOUNT)
    .annotate({
      default: GlitchAmount.make(0.5),
      description: 'How far a band jumps at most, picture units.',
    })
    .pipe(Schema.optionalKey),
  beats: CycleBeats.annotate({
    default: CycleBeats.make(4),
    description: 'In how many beats the bands jump eight times. 0 holds them still.',
  }).pipe(Schema.optionalKey),
  kind: Schema.Literal('glitch').annotate({
    description: KIND,
  }),
  seed,
  size: pictureNumbersOf(BAND_HEIGHT)
    .annotate({
      default: BandHeight.make(0.2),
      description: 'How high a band is, picture units.',
    })
    .pipe(Schema.optionalKey),
  wet,
});

/**
 * Pushes a layer forward in time with the beat.
 */
export const ZoomPulseEffect = Schema.Struct({
  amount: pictureNumbersOf(PULSE_AMOUNT)
    .annotate({
      default: PulseAmount.make(0.2),
      description: 'How far the layer is pushed forward, a share of its size.',
    })
    .pipe(Schema.optionalKey),
  beats: CycleBeats.annotate({
    default: CycleBeats.make(1),
    description: 'How many beats lie between two pushes. 0 holds it still.',
  }).pipe(Schema.optionalKey),
  kind: Schema.Literal('zoom-pulse').annotate({
    description: KIND,
  }),
  wet,
});

/**
 * Turns every colour of a layer round the colour wheel.
 */
export const HueShiftEffect = Schema.Struct({
  amount: pictureNumbersOf(EFFECT_ANGLE)
    .annotate({
      default: EffectDegrees.make(180),
      description: 'How far every colour is turned, degrees.',
    })
    .pipe(Schema.optionalKey),
  beats: CycleBeats.annotate({
    default: CycleBeats.make(0),
    description: 'How long the colours take to go once round on top of that, beats. 0 holds them still.',
  }).pipe(Schema.optionalKey),
  kind: Schema.Literal('hue-shift').annotate({
    description: KIND,
  }),
  wet,
});

/**
 * Keeps only what is bright of a layer.
 */
export const ThresholdEffect = Schema.Struct({
  amount: pictureNumbersOf(LEVEL)
    .annotate({
      default: Level.make(0.5),
      description: 'How bright a place has to be to stay.',
    })
    .pipe(Schema.optionalKey),
  kind: Schema.Literal('threshold').annotate({
    description: KIND,
  }),
  size: pictureNumbersOf(LEVEL)
    .annotate({
      default: Level.make(0.2),
      description: 'Over how much brightness it eases in. 0 cuts hard.',
    })
    .pipe(Schema.optionalKey),
  wet,
});

/**
 * Cuts the light of a layer into steps.
 */
export const PosteriseEffect = Schema.Struct({
  count: pictureCountsOf(LightSteps)
    .annotate({
      default: LightSteps.make(4),
      description: 'Into how many steps the light is cut.',
    })
    .pipe(Schema.optionalKey),
  kind: Schema.Literal('posterise').annotate({
    description: KIND,
  }),
  wet,
});

/**
 * Swaps dark for light.
 */
export const InvertEffect = Schema.Struct({
  kind: Schema.Literal('invert').annotate({
    description: KIND,
  }),
  wet,
});

/**
 * Shows a layer in flashes, in time with the beat.
 */
export const StrobeEffect = Schema.Struct({
  amount: pictureNumbersOf(LEVEL)
    .annotate({
      default: Level.make(0.25),
      description: 'For how much of the time from flash to flash the layer shows.',
    })
    .pipe(Schema.optionalKey),
  beats: CycleBeats.annotate({
    default: CycleBeats.make(1),
    description: 'How many beats lie between two flashes. 0 holds it still.',
  }).pipe(Schema.optionalKey),
  kind: Schema.Literal('strobe').annotate({
    description: KIND,
  }),
  size: pictureNumbersOf(LEVEL)
    .annotate({
      default: Level.make(0.2),
      description: 'Over how much of the time from flash to flash it dies away.',
    })
    .pipe(Schema.optionalKey),
  wet,
});

/**
 * How many pictures an echo lays over one another where it does not say.
 */
export const ECHOES = EchoCount.make(3);

/**
 * Lays earlier pictures of a layer over it.
 */
export const EchoEffect = Schema.Struct({
  amount: pictureNumbersOf(LEVEL)
    .annotate({
      default: Level.make(0.5),
      description: 'How bright each picture is beside the one before it.',
    })
    .pipe(Schema.optionalKey),
  count: pictureCountsOf(EchoCount)
    .annotate({
      default: ECHOES,
      description: 'How many pictures lie over one another. Each counts towards the 24 the layers of a picture may draw.',
    })
    .pipe(Schema.optionalKey),
  kind: Schema.Literal('echo').annotate({
    description: KIND,
  }),
  size: pictureNumbersOf(LEVEL)
    .annotate({
      default: Level.make(0.1),
      description: 'How far each one is behind the one before it, a share of the layer’s cycle.',
    })
    .pipe(Schema.optionalKey),
  wet,
});

/**
 * Pulls the red, green and blue of a layer apart.
 */
export const SplitEffect = Schema.Struct({
  amount: pictureNumbersOf(EFFECT_ANGLE)
    .annotate({
      default: EffectDegrees.make(0),
      description: 'In which direction they are pulled apart, degrees: 0 is across, 90 is up.',
    })
    .pipe(Schema.optionalKey),
  kind: Schema.Literal('split').annotate({
    description: KIND,
  }),
  size: pictureNumbersOf(LEVEL)
    .annotate({
      default: Level.make(0.05),
      description: 'How far apart they are drawn, picture units.',
    })
    .pipe(Schema.optionalKey),
  wet,
});

/**
 * An effect on a layer of the screens. Each kind takes only the fields it reads, each in the kind's own range.
 */
export const ScreenEffect = Schema.Union([PixelateEffect, TwirlEffect, WarpEffect, GlitchEffect, ZoomPulseEffect, HueShiftEffect, ThresholdEffect, PosteriseEffect, InvertEffect, StrobeEffect, EchoEffect, SplitEffect], {
  mode: 'oneOf',
}).pipe(Schema.toTaggedUnion('kind'));

/**
 * An effect on a layer of the screens.
 */
export type ScreenEffect = typeof ScreenEffect.Type;
