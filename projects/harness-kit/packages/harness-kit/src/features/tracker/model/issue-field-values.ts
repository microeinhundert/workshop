import { Function, Option, Record, Schema } from 'effect';

/**
 * The fields of an issue by their tracker-specific names, such as `labels` or a custom field's id, with JSON values.
 */
export const IssueFieldsSchema = Schema.JsonObject.annotate({
  description: "The fields of an issue by their tracker-specific names, such as `labels` or a custom field's id, with JSON values.",
});

/**
 * The fields of an issue by their tracker-specific names.
 */
export type IssueFields = typeof IssueFieldsSchema.Type;

/**
 * Reads a field value given on the command line as JSON, such as `3` or `["web"]`.
 */
const decodeJsonValue = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Json));

/**
 * A field value given on the command line: the JSON it reads as, such as a number or a list, or else the text itself.
 */
const fieldValue = (text: string) => {
  return Option.getOrElse(decodeJsonValue(text), Function.constant(text));
};

/**
 * The `--field name=value` pairs given on the command line, by name.
 */
type FieldPairs = {
  readonly [Name in string]: string;
};

/**
 * The fields of a new issue from the `--field name=value` pairs given, none when none are.
 */
export const issueFieldValues = (pairs: Option.Option<FieldPairs>): IssueFields => {
  return Option.match(pairs, {
    onNone: Function.constant({}),
    onSome: (given) => {
      return Record.map(given, fieldValue);
    },
  });
};
