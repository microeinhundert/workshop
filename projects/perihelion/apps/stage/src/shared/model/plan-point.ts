import { Function, Schema, SchemaGetter, SchemaTransformation, Tuple } from 'effect';

import { refusedAsForm } from '#src/shared/model/text-form.ts';

/**
 * A point in the stage plan's frame, metres, along its three axes (`StageSpace.h`): `across` the stage (its x,
 * positive to the audience's right), `up` from the hall's floor (its y), and `toward` the audience from the stage's
 * centre line (its z).
 */
export const PlanPoint = Schema.Struct({
  across: Schema.Finite,
  toward: Schema.Finite,
  up: Schema.Finite,
});

/**
 * A point in the stage plan's frame, metres.
 */
export type PlanPoint = typeof PlanPoint.Type;

/**
 * A point in the form `<x>,<y>,<z>` (`-7.6,2.1,0.25`), decoded into a {@link PlanPoint}. Each coordinate is a decimal
 * number as the template reads one, so blank text, a space, `0x10` or `0b11` is no coordinate (which `Number()` would
 * read as 0, 16 or 3), and neither is `1.`, a point with no digit after it; a sign and a leading point are, so `+1`
 * reads 1, `.5` reads 0.5 and `-0` reads negative zero, which {@link planPointText} writes as `0`; scientific notation
 * is a decimal number to the template, so `1e3` reads 1000. Decode-only:
 * {@link planPointText} writes a point.
 */
const PlanPointTemplate = Schema.TemplateLiteralParser([Schema.Finite, ',', Schema.Finite, ',', Schema.Finite]).pipe(
  Schema.decodeTo(PlanPoint, {
    decode: SchemaGetter.transform((parts) => {
      return {
        across: Tuple.get(parts, 0),
        toward: Tuple.get(parts, 4),
        up: Tuple.get(parts, 2),
      };
    }),
    encode: SchemaGetter.forbidden(Function.constant('A plan point is only read from text: planPointText writes one.')),
  }),
);

/**
 * A point as a command line passes it, any text, which decodes only in the form `<x>,<y>,<z>` and is otherwise refused
 * as such.
 */
export const PlanPointText = Schema.String.pipe(Schema.decodeTo(PlanPointTemplate, SchemaTransformation.passthroughSupertype()), refusedAsForm('across,up,toward in metres, such as -7.6,2.1,2.8'));

/**
 * A point as the stage's switches take it and {@link PlanPointText} reads it back, `<x>,<y>,<z>`.
 */
export const planPointText = ({ across, toward, up }: PlanPoint) => {
  return `${across},${up},${toward}`;
};
