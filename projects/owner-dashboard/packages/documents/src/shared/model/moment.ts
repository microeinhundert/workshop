import { Schema } from 'effect';

import { exactly } from '#src/shared/model/exactly.ts';

/**
 * A time that says where it is meant: in UTC, or so far from it.
 */
const ZONED = /(?:Z|[+-]\d{2}:?\d{2})$/u;

/**
 * A moment as it is stored. One without a zone is read as UTC, which its writer may not have meant.
 */
export const MomentSchema = exactly((text) => {
  return ZONED.test(text);
}, 'Say the zone of a time: end it with Z, or with an offset such as +02:00').pipe(Schema.decodeTo(Schema.DateTimeUtcFromString));
