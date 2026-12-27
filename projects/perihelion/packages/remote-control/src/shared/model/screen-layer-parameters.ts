import { Schema } from 'effect';

import { LEVEL } from '#src/shared/model/channel-measures.ts';
import { pictureCountsOf, pictureNumbersOf } from '#src/shared/model/picture-channel.ts';
import { CONTRAST, CYCLE_PHASE, DISTORTION, OUTLINE, POSITION, REVEAL_ANGLE, ROTATION, SCALE, STRETCH } from '#src/shared/model/screen-channels.ts';
import { ScreenDrawingElement } from '#src/shared/model/screen-drawing-element.ts';
import { ScreenEffect } from '#src/shared/model/screen-effect.ts';
import { effectsOf, elementsOf, paletteOf } from '#src/shared/model/screen-lists.ts';
import { CycleBeats, DrawingName, FormCount, NoiseOctaves, RepeatCount, SegmentCount, VariationSeed } from '#src/shared/model/screen-measures.ts';
import { DrawingOrder, DrawingPaint, DrawingReveal, ScreenBlend, ScreenCurve, ScreenDirection } from '#src/shared/model/screen-words.ts';
import { StageColour } from '#src/shared/model/stage-colour.ts';

/**
 * Everything of a layer of a picture on the screens but its name and what draws it: a layer gives it, and an override
 * changes it.
 */
export const ScreenLayerParameters = Schema.Struct({
  beats: CycleBeats.annotate({
    description: 'How many beats one cycle takes. 0 stands still. A number that divides 192, such as 1, 2, 4, 8, 16 or 32, runs through the show without a jump.',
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
  draw: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'How much of each line of the drawing is drawn, from the line’s start. The edge that `Outline` draws is a line too.',
    })
    .pipe(Schema.optionalKey),
  drawing: DrawingName.annotate({
    description: 'The drawing it shows, by its name, one the Desk stored. It follows the drawing: storing the name again changes what it shows. A layer of the generator `Drawing` names one, and no other layer does.',
  }).pipe(Schema.optionalKey),
  drawOrder: DrawingOrder.annotate({
    description: 'In which order the lines of the drawing are drawn: all at once, or one after the other, as its file has them.',
  }).pipe(Schema.optionalKey),
  effects: effectsOf(ScreenEffect)
    .annotate({
      description:
        'Its effects, each working on what the one before it left. Lengths are in picture units, a unit being half the frame’s height. The layers of a picture draw 24 pictures at most: one each, a drawing as many as it takes to draw, times its echoes, times three where a split or a glitch parts its colours.',
    })
    .pipe(Schema.optionalKey),
  elements: elementsOf(ScreenDrawingElement)
    .annotate({
      description: 'What it changes on single elements of the drawing, each on every element within it too.',
    })
    .pipe(Schema.optionalKey),
  fill: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'How strongly the surfaces of the drawing show. At 0 only its lines and edges do.',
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
  outline: pictureNumbersOf(OUTLINE)
    .annotate({
      description: 'How wide the edge of each surface of the drawing is drawn, LEDs. 0 draws none.',
    })
    .pipe(Schema.optionalKey),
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
  positionAcross: pictureNumbersOf(POSITION)
    .annotate({
      description: 'How far its centre lies to the right of the frame’s, picture units. A unit is half the frame’s height.',
    })
    .pipe(Schema.optionalKey),
  positionUp: pictureNumbersOf(POSITION)
    .annotate({
      description: 'How far its centre lies above the frame’s, picture units. A unit is half the frame’s height.',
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
  reveal: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'How much of the drawing is uncovered.',
    })
    .pipe(Schema.optionalKey),
  revealAngle: pictureNumbersOf(REVEAL_ANGLE)
    .annotate({
      description: 'Which way the edge that uncovers the drawing moves, degrees, counter-clockwise from the right.',
    })
    .pipe(Schema.optionalKey),
  revealKind: DrawingReveal.annotate({
    description: 'How the drawing is uncovered: behind an edge that moves across it, or from its centre out.',
  }).pipe(Schema.optionalKey),
  rotation: pictureNumbersOf(ROTATION)
    .annotate({
      description: 'How far it is turned, degrees, counter-clockwise.',
    })
    .pipe(Schema.optionalKey),
  scale: pictureNumbersOf(SCALE)
    .annotate({
      description: 'How large it is: 2 is twice as large.',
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
  stretch: pictureNumbersOf(STRETCH)
    .annotate({
      description: 'How much wider than high it is drawn: 2 is twice as wide.',
    })
    .pipe(Schema.optionalKey),
  trace: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'How long the lit part of each line of the drawing is, a share of the line. Below 1 it runs along the line once in a cycle.',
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
