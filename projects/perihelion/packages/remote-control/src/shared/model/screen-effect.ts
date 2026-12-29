// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { LEVEL } from '#src/shared/model/channel-measures.ts';
import { Level } from '#src/shared/model/desk-measures.ts';
import { pictureCountsOf, pictureNumbersOf } from '#src/shared/model/picture-channel.ts';
import { EFFECT_KIND, effectWet } from '#src/shared/model/screen-effect-fields.ts';
import { EchoCount, EFFECT_ANGLE, EffectDegrees, LightSteps } from '#src/shared/model/screen-effect-measures.ts';
import { CycleBeats } from '#src/shared/model/screen-measures.ts';
import { GlitchEffect, PixelateEffect, TwirlEffect, WarpEffect, ZoomPulseEffect } from '#src/shared/model/screen-place-effect.ts';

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
    description: EFFECT_KIND,
  }),
  wet: effectWet,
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
    description: EFFECT_KIND,
  }),
  size: pictureNumbersOf(LEVEL)
    .annotate({
      default: Level.make(0.2),
      description: 'Over how much brightness it eases in. 0 cuts hard.',
    })
    .pipe(Schema.optionalKey),
  wet: effectWet,
});

/**
 * Cuts the light of a layer into steps.
 */
export const PosteriseEffect = Schema.Struct({
  count: pictureCountsOf(LightSteps)
    .annotate({
      default: LightSteps.make(4),
      description: 'Into how many steps the light is cut. However many, the layer counts for three times its pictures.',
    })
    .pipe(Schema.optionalKey),
  kind: Schema.Literal('posterise').annotate({
    description: EFFECT_KIND,
  }),
  wet: effectWet,
});

/**
 * Swaps dark for light.
 */
export const InvertEffect = Schema.Struct({
  kind: Schema.Literal('invert').annotate({
    description: EFFECT_KIND,
  }),
  wet: effectWet,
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
    description: EFFECT_KIND,
  }),
  size: pictureNumbersOf(LEVEL)
    .annotate({
      default: Level.make(0.2),
      description: 'Over how much of the time from flash to flash it dies away.',
    })
    .pipe(Schema.optionalKey),
  wet: effectWet,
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
    description: EFFECT_KIND,
  }),
  size: pictureNumbersOf(LEVEL)
    .annotate({
      default: Level.make(0.1),
      description:
        'How far each one is behind the one before it, a share of the layer’s cycle. A drawing shows as it was then: where it stood, how far it was drawn, filled and uncovered, and how strongly its elements showed. Its colours, `Glow` and `Level` are those of now.',
    })
    .pipe(Schema.optionalKey),
  wet: effectWet,
});

/**
 * Pulls the red, green and blue of a layer apart.
 */
export const SplitEffect = Schema.Struct({
  angle: pictureNumbersOf(EFFECT_ANGLE)
    .annotate({
      default: EffectDegrees.make(0),
      description: 'In which direction they are pulled apart, degrees: 0 is across, 90 is up.',
    })
    .pipe(Schema.optionalKey),
  kind: Schema.Literal('split').annotate({
    description: EFFECT_KIND,
  }),
  size: pictureNumbersOf(LEVEL)
    .annotate({
      default: Level.make(0.05),
      description: 'How far apart they are drawn, picture units.',
    })
    .pipe(Schema.optionalKey),
  wet: effectWet,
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
