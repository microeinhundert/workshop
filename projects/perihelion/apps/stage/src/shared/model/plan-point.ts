import { Schema, SchemaTransformation, Tuple } from 'effect';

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
 * A coordinate as a command line writes it: a finite number of metres, never blank (which a number reads as 0).
 */
const MetresText = Schema.NonEmptyString.pipe(Schema.decodeTo(Schema.Finite, SchemaTransformation.numberFromString));

/**
 * A point in the form `<x>,<y>,<z>` (`-7.6,2.1,0.25`), decoded into a {@link PlanPoint}.
 */
const PlanPointTemplate = Schema.TemplateLiteralParser([MetresText, ',', MetresText, ',', MetresText]).pipe(
  Schema.decodeTo(
    PlanPoint,
    SchemaTransformation.transform({
      decode: (parts) => {
        return {
          across: Tuple.get(parts, 0),
          toward: Tuple.get(parts, 4),
          up: Tuple.get(parts, 2),
        };
      },
      encode: ({ across, toward, up }) => {
        return Tuple.make<readonly [number, ',', number, ',', number]>(across, ',', up, ',', toward);
      },
    }),
  ),
);

/**
 * A point as a command line passes it, any text, which decodes only in the form `<x>,<y>,<z>`.
 */
export const PlanPointText = Schema.String.pipe(Schema.decodeTo(PlanPointTemplate, SchemaTransformation.passthroughSupertype()));

/**
 * A point as the stage's switches take it, `<x>,<y>,<z>`.
 */
export const planPointText = ({ across, toward, up }: PlanPoint) => {
  return `${across},${up},${toward}`;
};
