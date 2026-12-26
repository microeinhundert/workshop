import { Function, Schema, Struct } from 'effect';

import { Selection, SelectionOrder } from '#src/shared/model/selection.ts';

/**
 * `EPerihelionSelectionOrder` by the names Remote Control reads and writes.
 */
export const WireSelectionOrder = Schema.Literals(['Heads', 'Lines', 'Cells']).transform(SelectionOrder.literals);

/**
 * `FPerihelionSelection`, which of the heads or projectors an entry names it programs.
 */
export const WireSelection = Selection.mapFields(
  Struct.evolve({
    order: Function.constant(Schema.optionalKey(WireSelectionOrder)),
  }),
).pipe(
  Schema.encodeKeys({
    blocks: 'Blocks',
    every: 'Every',
    groups: 'Groups',
    isPanMirrored: 'bIsPanMirrored',
    isTiltMirrored: 'bIsTiltMirrored',
    offset: 'Offset',
    order: 'Order',
    wings: 'Wings',
  }),
);
