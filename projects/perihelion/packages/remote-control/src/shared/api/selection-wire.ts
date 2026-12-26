import { Function, Schema, Struct } from 'effect';

import { type Selection, SelectionOrder } from '#src/shared/model/selection.ts';

/**
 * `EPerihelionSelectionOrder` by the names Remote Control reads and writes.
 */
export const WireSelectionOrder = Schema.Literals(['Heads', 'Lines', 'Cells']).transform(SelectionOrder.literals);

/**
 * `FPerihelionSelection`, as an entry of heads or of projectors takes it.
 */
export const wireSelection = (selection: typeof Selection) => {
  return selection
    .mapFields(
      Struct.evolve({
        order: Function.constant(Schema.optionalKey(WireSelectionOrder)),
      }),
    )
    .pipe(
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
};
