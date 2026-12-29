// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Schema } from 'effect';

import { DESK_NAME_FORM } from '#src/shared/model/desk-name.ts';
import { repeatedNameRefusal } from '#src/shared/model/repeated-name.ts';
import { drawingsOf, MOST_STORED_DRAWINGS } from '#src/shared/model/screen-lists.ts';
import { DrawingName, ElementId, SvgText } from '#src/shared/model/screen-measures.ts';

/**
 * An SVG for the screens under a name, which every layer of the generator `drawing` that names it shows.
 */
export const ScreenDrawing = Schema.Struct({
  name: DrawingName.annotate({
    description: `The name. ${DESK_NAME_FORM}`,
  }),
  svg: SvgText.annotate({
    description: 'The text of the SVG. The Stage reads shapes, strokes, plain colours and gradients, and refuses anything else with the line and the element it stands in.',
  }),
});

/**
 * An SVG for the screens under a name.
 */
export type ScreenDrawing = typeof ScreenDrawing.Type;

/**
 * Drawings for the screens to store under their names (`setScreenDrawings`).
 */
export const ScreenDrawingsCommand = Schema.Struct({
  drawings: drawingsOf(ScreenDrawing).annotate({
    description: `The drawings, each under a name of its own. The Desk stores all of them, or none where it refuses one. A name the Desk holds takes the new drawing, and every layer that shows it shows that from the next frame on. The Desk holds ${MOST_STORED_DRAWINGS}.`,
  }),
}).check(
  Schema.makeFilter(({ drawings }) => {
    return repeatedNameRefusal('drawings', drawings);
  }),
);

/**
 * Drawings for the screens to store under their names.
 */
export type ScreenDrawingsCommand = typeof ScreenDrawingsCommand.Type;

/**
 * Drawings to remove (`removeScreenDrawings`).
 */
export const ScreenDrawingRemoval = Schema.Struct({
  names: Schema.Array(DrawingName).annotate({
    description: 'The names of the drawings, each one the Desk stored or is still storing. What shows one goes on showing it, but no command can name it any more.',
  }),
});

/**
 * Drawings to remove.
 */
export type ScreenDrawingRemoval = typeof ScreenDrawingRemoval.Type;

/**
 * A drawing the Desk holds, as the state reports it: without its text.
 */
export const StoredDrawing = Schema.Struct({
  elements: Schema.Array(ElementId).annotate({
    description: 'The `id` of each of its elements that a layer can change, an element before those within it.',
  }),
  name: DrawingName.annotate({
    description: 'The name it is stored under.',
  }),
});

/**
 * A drawing the Desk holds.
 */
export type StoredDrawing = typeof StoredDrawing.Type;
