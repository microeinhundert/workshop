// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { pictureNumbersOf } from '#src/shared/model/picture-channel.ts';
import { EFFECT_KIND, effectWet } from '#src/shared/model/screen-effect-fields.ts';
import {
  BLOCK_SIZE,
  BlockSize,
  EFFECT_ANGLE,
  EFFECT_REACH,
  EffectDegrees,
  EffectReach,
  GLITCH_AMOUNT,
  GlitchAmount,
  PULSE_AMOUNT,
  PulseAmount,
  SLICE_SIZE,
  SliceSize,
  TWIRL_AMOUNT,
  TwirlDegrees,
  WARP_AMOUNT,
  WarpAmount,
} from '#src/shared/model/screen-effect-measures.ts';
import { CycleBeats, VariationSeed } from '#src/shared/model/screen-measures.ts';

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
    description: EFFECT_KIND,
  }),
  size: pictureNumbersOf(BLOCK_SIZE)
    .annotate({
      default: BlockSize.make(0.1),
      description: 'How wide a block is, picture units.',
    })
    .pipe(Schema.optionalKey),
  wet: effectWet,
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
    description: EFFECT_KIND,
  }),
  size: pictureNumbersOf(EFFECT_REACH)
    .annotate({
      default: EffectReach.make(2),
      description: 'How far from the centre the turn has died out, picture units.',
    })
    .pipe(Schema.optionalKey),
  wet: effectWet,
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
    description: EFFECT_KIND,
  }),
  seed,
  size: pictureNumbersOf(EFFECT_REACH)
    .annotate({
      default: EffectReach.make(0.5),
      description: 'How wide the forms of the noise are, picture units.',
    })
    .pipe(Schema.optionalKey),
  wet: effectWet,
});

/**
 * Tears a layer into thick and thin slices that jump along themselves, with red, green and blue apart where one jumped.
 */
export const GlitchEffect = Schema.Struct({
  amount: pictureNumbersOf(GLITCH_AMOUNT)
    .annotate({
      default: GlitchAmount.make(0.5),
      description: 'How far a slice jumps at most, picture units. Most jump a little and a few jump far.',
    })
    .pipe(Schema.optionalKey),
  angle: pictureNumbersOf(EFFECT_ANGLE)
    .annotate({
      default: EffectDegrees.make(0),
      description: 'In which direction the slices lie and jump and their colours part, degrees: 0 is across, 90 is up.',
    })
    .pipe(Schema.optionalKey),
  beats: CycleBeats.annotate({
    default: CycleBeats.make(4),
    description: 'In how many beats the slices jump eight times. 0 holds them still.',
  }).pipe(Schema.optionalKey),
  kind: Schema.Literal('glitch').annotate({
    description: EFFECT_KIND,
  }),
  seed,
  size: pictureNumbersOf(SLICE_SIZE)
    .annotate({
      default: SliceSize.make(0.1),
      description: 'How large the slices are, picture units. Thick ones are three times as wide, thin ones half as wide.',
    })
    .pipe(Schema.optionalKey),
  wet: effectWet,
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
    description: EFFECT_KIND,
  }),
  wet: effectWet,
});
