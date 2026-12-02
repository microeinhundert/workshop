import { Schema } from 'effect';

/**
 * How finely a capture date is known: to the day, the month or the year.
 */
export const CaptureDatePrecisionSchema = Schema.Literals(['day', 'month', 'year']);

/**
 * How finely a capture date is known, as {@link CaptureDatePrecisionSchema} decodes it.
 */
export type CaptureDatePrecision = typeof CaptureDatePrecisionSchema.Type;

/**
 * Where a capture date comes from: the camera's own record of when it took the photograph (`camera`, EXIF
 * `DateTimeOriginal`), or the date the provider's description of the photograph states (`description`). An upload,
 * index or modification time is never a capture date.
 */
export const CaptureDateSourceSchema = Schema.Literals(['camera', 'description']);

/**
 * A calendar date at its precision, in ISO form: `2023-05-01` for a day, `2023-05` for a month, `2023` for a year.
 */
export const CalendarDateSchema = Schema.String.check(Schema.isPattern(/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/u));

/**
 * What is known of when a photograph was taken: a date at its precision and the source that states it (`Known`),
 * nothing (`Unknown`), or dates its sources disagree on (`Conflicting`).
 */
export const CaptureDateEvidence = Schema.TaggedUnion({
  Conflicting: {
    dates: Schema.Array(CalendarDateSchema),
  },
  Known: {
    date: CalendarDateSchema,
    precision: CaptureDatePrecisionSchema,
    source: CaptureDateSourceSchema,
  },
  Unknown: {},
});

/**
 * What is known of when a photograph was taken, as {@link CaptureDateEvidence} decodes it.
 */
export type CaptureDateEvidence = typeof CaptureDateEvidence.Type;
