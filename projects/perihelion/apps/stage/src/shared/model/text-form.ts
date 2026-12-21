import { Effect, Function, Schema, SchemaIssue } from 'effect';

/**
 * Refuses any text the schema cannot decode with one issue stating the form it takes (`red,green,blue, each a number,
 * such as 1,0.1,0.05`), in place of the issues Effect raises within it (`a string matching template literal parts`,
 * `a valid JSON string`), which name how the text is read and not what a person should type.
 */
export const refusedAsForm = (expected: string) => {
  return <Text extends Schema.Constraint>(text: Text) => {
    return Schema.catchDecoding<Text>(
      Function.constant(
        Effect.fail(
          new SchemaIssue.InvalidValue({
            expected,
          }),
        ),
      ),
    )(text);
  };
};
