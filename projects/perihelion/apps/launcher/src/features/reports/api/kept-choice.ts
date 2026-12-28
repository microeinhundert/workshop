import { Schema } from 'effect';

import { ConsentIdSchema } from '#src/features/reports/model/reports-standing.ts';
import { keptFile } from '#src/shared/api/kept-file.ts';

/**
 * The choice as it is kept: whether the person agreed to send reports, and the id of a yes. A Launcher that knew of no
 * ids kept a yes without one.
 */
const KeptChoice = Schema.Struct({
  areSent: Schema.Boolean,
  consentId: Schema.optionalKey(ConsentIdSchema),
});

/**
 * The choice as it is kept.
 */
export type KeptChoice = typeof KeptChoice.Type;

/**
 * The choice whether reports are sent. Without one the person is asked.
 */
export const keptChoice = keptFile('reports.json', KeptChoice);
