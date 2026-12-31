import { Effect, Function, Schema, Struct } from 'effect';

import { wirePictureNumbers } from '#src/shared/api/channel-wire.ts';
import { WireColour } from '#src/shared/api/colour-wire.ts';
import { deskOptional } from '#src/shared/api/desk-optional.ts';
import { LEVEL } from '#src/shared/model/channel-measures.ts';
import { ScreenDrawingElement } from '#src/shared/model/screen-drawing-element.ts';
import { ScreenDrawing, ScreenDrawingRemoval, ScreenDrawingsCommand, StoredDrawing } from '#src/shared/model/screen-drawing.ts';
import { drawingsOf } from '#src/shared/model/screen-lists.ts';

/**
 * A channel of an element that is a share.
 */
const share = Function.constant(wirePictureNumbers(LEVEL));

/**
 * `FPerihelionScreenDrawingElement`, what a layer changes on one element of its drawing.
 */
export const WireDrawingElement = ScreenDrawingElement.mapFields(
  Struct.evolve({
    color: Function.constant(deskOptional('Color', WireColour)),
    draw: share,
    level: share,
  }),
).pipe(
  Schema.encodeKeys({
    color: 'Color',
    draw: 'Draw',
    id: 'Id',
    level: 'Level',
  }),
);

/**
 * `FPerihelionScreenDrawing`, an SVG under a name.
 */
export const WireScreenDrawing = ScreenDrawing.pipe(
  Schema.encodeKeys({
    name: 'Name',
    svg: 'Svg',
  }),
);

/**
 * `FPerihelionScreenDrawings`, the command of `SetScreenDrawings`.
 */
export const WireScreenDrawings = ScreenDrawingsCommand.mapFields(
  Struct.evolve({
    drawings: Function.constant(drawingsOf(WireScreenDrawing)),
  }),
  {
    unsafePreserveChecks: true,
  },
).pipe(
  Schema.encodeKeys({
    drawings: 'Drawings',
  }),
);

/**
 * `FPerihelionScreenDrawingRemoval`, the command of `RemoveScreenDrawings`.
 */
export const WireScreenDrawingRemoval = ScreenDrawingRemoval.pipe(
  Schema.encodeKeys({
    names: 'Names',
  }),
);

/**
 * `FPerihelionScreenDrawingState`, a drawing the Desk holds. A push
 * leaves out the empty list of one without elements to change.
 */
export const WireStoredDrawing = StoredDrawing.mapFields(
  Struct.evolve({
    elements: Schema.withDecodingDefaultKey(Effect.succeed([])),
  }),
).pipe(
  Schema.encodeKeys({
    elements: 'Elements',
    name: 'Name',
  }),
);
