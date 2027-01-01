import { Array, HashMap, Option, pipe, Schema, SchemaTransformation, String, Tuple } from 'effect';

/**
 * The stage's line for the moment a picture shows, after the time and frame the engine puts first
 * (`Private/HallSound/PictureDelay.cpp`): its number, the moment of the show, the
 * moment that is heard meanwhile, and when the desk settled it by the machine's clock.
 */
const ShownLine = Schema.String.pipe(
  Schema.decodeTo(Schema.TemplateLiteralParser([Schema.String, 'LogPerihelionPictures: Verbose: Picture ', Schema.Int, ' shows ', Schema.Finite, ' s and hears ', Schema.Finite, ' s at ', Schema.Finite, ' s.']), SchemaTransformation.passthroughSupertype()),
);

/**
 * The stage's line for a picture the graphics processor is done with: its number, and when by the machine's clock.
 */
const DoneLine = Schema.String.pipe(Schema.decodeTo(Schema.TemplateLiteralParser([Schema.String, 'LogPerihelionPictures: Verbose: Picture ', Schema.Int, ' is done at ', Schema.Finite, ' s.']), SchemaTransformation.passthroughSupertype()));

/**
 * Reads a line as the stage's line for the moment a picture shows, none where it is not that line.
 */
const decodeShownLine = Schema.decodeOption(ShownLine);

/**
 * Reads a line as the stage's line for a picture that is done, none where it is not that line.
 */
const decodeDoneLine = Schema.decodeOption(DoneLine);

/**
 * A picture of the stage: the moment of the show it shows and the one that was heard as the desk
 * settled it, both in seconds from the show's first beat, and when that was and when the graphics
 * processor was done with it, in seconds of the machine's clock.
 */
export interface LoggedPicture {
  readonly doneAt: number;
  readonly heard: number;
  readonly settledAt: number;
  readonly shown: number;
}

/**
 * The pictures in the log of a stage that wrote each of them, in their order. One that
 * was not done when the log ended is left out.
 */
export const loggedPictures = (log: string): readonly LoggedPicture[] => {
  const lines = String.split(log, '\n');

  const done = pipe(
    lines,
    Array.map((line) => {
      return Option.map(decodeDoneLine(line), (parts) => {
        return Tuple.make(Tuple.get(parts, 2), Tuple.get(parts, 4));
      });
    }),
    Array.getSomes,
    HashMap.fromIterable,
  );

  return pipe(
    lines,
    Array.map((line) => {
      return Option.flatMap(decodeShownLine(line), (parts) => {
        return Option.map(HashMap.get(done, Tuple.get(parts, 2)), (doneAt): LoggedPicture => {
          return {
            doneAt,
            heard: Tuple.get(parts, 6),
            settledAt: Tuple.get(parts, 8),
            shown: Tuple.get(parts, 4),
          };
        });
      });
    }),
    Array.getSomes,
  );
};
