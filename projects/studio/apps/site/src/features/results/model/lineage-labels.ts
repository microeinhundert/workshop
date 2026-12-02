import { LookupTable } from '@microeinhundert/effect-kit';

import type { LineageRelation } from '#src/features/generations/model/generation-lineage.ts';

/**
 * The text of the link to each generation or group a generation relates to.
 */
export const LINEAGE_LABELS = LookupTable.make<LineageRelation, string>({
  group: 'Open its group',
  parent: 'Open the image it was edited from',
  repeatOf: 'Open the image it repeats',
});
