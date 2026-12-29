// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { LEVEL } from '#src/shared/model/channel-measures.ts';
import { Level } from '#src/shared/model/desk-measures.ts';
import { pictureNumbersOf } from '#src/shared/model/picture-channel.ts';
import { OUTLINE, POSITION, REVEAL_ANGLE, ROTATION, SCALE, STRETCH } from '#src/shared/model/screen-channels.ts';
import { OutlineWidth, PictureScale, PictureStretch, PictureTurn, PictureUnits, RevealDegrees } from '#src/shared/model/screen-measures.ts';
import { DrawingOrder, DrawingReveal } from '#src/shared/model/screen-words.ts';

/**
 * Where a layer and the mask of one lie in the frame, and how each shows its drawing. An override takes them as they
 * are here, since what it leaves out stays as the layer has it.
 */
export const DRAWN_FIELDS = {
  draw: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'How much of each line of the drawing is drawn, from the line’s start. The edge that `Outline` draws is a line too.',
    })
    .pipe(Schema.optionalKey),
  drawOrder: DrawingOrder.annotate({
    description: 'In which order the lines of the drawing are drawn: all at once, or one after the other, as its file has them.',
  }).pipe(Schema.optionalKey),
  fill: pictureNumbersOf(LEVEL)
    .annotate({
      description: 'How strongly the surfaces of the drawing show. At 0 only its lines and edges do.',
    })
    .pipe(Schema.optionalKey),
  outline: pictureNumbersOf(OUTLINE)
    .annotate({
      description: 'How wide the edge of each surface of the drawing is drawn, LEDs. 0 draws none.',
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
};

/**
 * The same with what a layer and its mask take where they leave one out.
 */
export const DRAWN_FIELDS_BY_DEFAULT = {
  draw: DRAWN_FIELDS.draw.annotate({
    default: Level.make(1),
  }),
  drawOrder: DRAWN_FIELDS.drawOrder.annotate({
    default: 'together',
  }),
  fill: DRAWN_FIELDS.fill.annotate({
    default: Level.make(1),
  }),
  outline: DRAWN_FIELDS.outline.annotate({
    default: OutlineWidth.make(0),
  }),
  positionAcross: DRAWN_FIELDS.positionAcross.annotate({
    default: PictureUnits.make(0),
  }),
  positionUp: DRAWN_FIELDS.positionUp.annotate({
    default: PictureUnits.make(0),
  }),
  reveal: DRAWN_FIELDS.reveal.annotate({
    default: Level.make(1),
  }),
  revealAngle: DRAWN_FIELDS.revealAngle.annotate({
    default: RevealDegrees.make(0),
  }),
  revealKind: DRAWN_FIELDS.revealKind.annotate({
    default: 'across',
  }),
  rotation: DRAWN_FIELDS.rotation.annotate({
    default: PictureTurn.make(0),
  }),
  scale: DRAWN_FIELDS.scale.annotate({
    default: PictureScale.make(1),
  }),
  stretch: DRAWN_FIELDS.stretch.annotate({
    default: PictureStretch.make(1),
  }),
  trace: DRAWN_FIELDS.trace.annotate({
    default: Level.make(1),
  }),
};
