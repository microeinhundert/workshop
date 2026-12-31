// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { LEVEL } from '#src/shared/model/channel-measures.ts';
import { pictureCountsOf, pictureNumbersOf } from '#src/shared/model/picture-channel.ts';
import { CONTRAST, CYCLE_PHASE, DISTORTION } from '#src/shared/model/screen-channels.ts';
import { ScreenDrawingElement } from '#src/shared/model/screen-drawing-element.ts';
import { DRAWN_FIELDS } from '#src/shared/model/screen-drawn-fields.ts';
import { ScreenEffect } from '#src/shared/model/screen-effect.ts';
import { effectsOf, elementsOf, paletteOf } from '#src/shared/model/screen-lists.ts';
import { ScreenMaskChange } from '#src/shared/model/screen-mask.ts';
import { CycleBeats, DrawingName, FormCount, NoiseOctaves, RepeatCount, SegmentCount, VariationSeed } from '#src/shared/model/screen-measures.ts';
import { DrawingPaint, ScreenBlend, ScreenCurve, ScreenDirection } from '#src/shared/model/screen-words.ts';
import { StageColour } from '#src/shared/model/stage-colour.ts';

/**
 * Everything of a layer of a picture on the screens but its name
 * and what draws it: a layer gives it, and an override changes it.
 */
export const ScreenLayerParameters = Schema.Struct({
  ...DRAWN_FIELDS,
  beats: CycleBeats.annotate({
    description: 'How many beats one cycle takes. 0 stands still. A number that divides the beats of the Score, 192 in the built-in one, such as 1, 2, 4, 8, 16 or 32, runs through the show without a jump.',
  }).pipe(Schema.optionalKey),
  blend: ScreenBlend.annotate({
    description: 'How its light goes over the layers beneath it.',
  }).pipe(Schema.optionalKey),
  contrast: pictureNumbersOf(CONTRAST)
    .annotate({
      description: 'The power its light is raised to, up to full: above 1 only the brightest parts stay, under 1 the dark parts lift.',
    })
    .pipe(Schema.optionalKey),
  count: pictureCountsOf(FormCount)
    .annotate({
      description: 'How many forms it draws: lines, rings, cells, stars.',
    })
    .pipe(Schema.optionalKey),
  curve: ScreenCurve.annotate({
    description: 'How it runs through its cycle.',
  }).pipe(Schema.optionalKey),
  density: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'The share of its places that are filled.',
    })
    .pipe(Schema.optionalKey),
  detail: pictureCountsOf(NoiseOctaves)
    .annotate({
      description: 'How fine its noise is, in octaves.',
    })
    .pipe(Schema.optionalKey),
  direction: ScreenDirection.annotate({
    description: 'Which way its cycle runs.',
  }).pipe(Schema.optionalKey),
  distortion: pictureNumbersOf(DISTORTION)
    .annotate({
      description: 'How far noise bends it, a share of the space between two forms.',
    })
    .pipe(Schema.optionalKey),
  drawing: DrawingName.annotate({
    description: 'The drawing it shows, by its name, one the Desk stored. It follows the drawing: storing the name again changes what it shows. A layer of the generator `Drawing` names one, and no other layer does.',
  }).pipe(Schema.optionalKey),
  effects: effectsOf(ScreenEffect)
    .annotate({
      description:
        'Its effects, each working on what the one before it left. Lengths are in picture units, a unit being half the frame’s height. The layers of a picture draw 24 pictures at most: one each, a drawing as many as it takes to draw, times its echoes, times three where a split or a glitch parts its colours, and times three where a posterise cuts its light into steps.',
    })
    .pipe(Schema.optionalKey),
  elements: elementsOf(ScreenDrawingElement)
    .annotate({
      description: 'What it changes on single elements of the drawing, each on every element within it too.',
    })
    .pipe(Schema.optionalKey),
  first: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'The first setting that only its generator has.',
    })
    .pipe(Schema.optionalKey),
  glow: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'The share of its light that lies in the glow round its forms.',
    })
    .pipe(Schema.optionalKey),
  isMirroredAcross: Schema.Boolean.annotate({
    description: 'Whether its left half mirrors its right.',
  }).pipe(Schema.optionalKey),
  isMirroredUp: Schema.Boolean.annotate({
    description: 'Whether its lower half mirrors its upper.',
  }).pipe(Schema.optionalKey),
  level: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'How strongly it shows. At 0 it is not drawn.',
    })
    .pipe(Schema.optionalKey),
  mask: ScreenMaskChange.annotate({
    description:
      'The drawing that masks it, after its own effects: the layer shows where the drawing is, and what lies beneath shows everywhere else. How much the drawing covers counts, not its colours. The mask stands in the frame by itself and runs in the layer’s cycle.',
  }).pipe(Schema.optionalKey),
  paint: DrawingPaint.annotate({
    description: 'Which colours the drawing has: those of its file, the palette from its first shape to its last, or the palette by how light each of its colours is.',
  }).pipe(Schema.optionalKey),
  palette: paletteOf(StageColour)
    .annotate({
      description: 'Its colours, from the one for its darkest parts to the one for its brightest.',
    })
    .pipe(Schema.optionalKey),
  paletteShift: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'How far its colours are moved along the palette: 1 is once round.',
    })
    .pipe(Schema.optionalKey),
  phase: pictureNumbersOf(CYCLE_PHASE)
    .annotate({
      description: 'How far ahead it is in its cycle, degrees, a cycle being 360.',
    })
    .pipe(Schema.optionalKey),
  repeatAcross: pictureCountsOf(RepeatCount)
    .annotate({
      description: 'How many times it stands side by side.',
    })
    .pipe(Schema.optionalKey),
  repeatUp: pictureCountsOf(RepeatCount)
    .annotate({
      description: 'How many times it stands one over another.',
    })
    .pipe(Schema.optionalKey),
  second: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'The second setting that only its generator has.',
    })
    .pipe(Schema.optionalKey),
  seed: VariationSeed.annotate({
    description: 'Which variation it draws. Another number gives another one.',
  }).pipe(Schema.optionalKey),
  segments: pictureCountsOf(SegmentCount)
    .annotate({
      description: 'Into how many segments a kaleidoscope folds it. 0 leaves it unfolded.',
    })
    .pipe(Schema.optionalKey),
  softness: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'How soft the edges of its forms are, a share of their width.',
    })
    .pipe(Schema.optionalKey),
  width: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'How thick its forms are, a share of the space between two.',
    })
    .pipe(Schema.optionalKey),
});

/**
 * Everything of a layer but its name and what draws it.
 */
export type ScreenLayerParameters = typeof ScreenLayerParameters.Type;
