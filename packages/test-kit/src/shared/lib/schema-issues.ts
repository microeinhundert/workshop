import { type SchemaAST, SchemaIssue } from 'effect';

/**
 * Words an issue as Effect words the message of a `SchemaError`, the issue's path after it (`\n  at ["Act"]`). A test
 * builds the issue it expects, by its kind, its path and the project's own words, and leaves the words around them to
 * Effect, so a change to Effect's wording changes no test. A test compares a `SchemaError`'s message with these, never
 * the error whole: it holds only its issue, whose tree records how Effect reached the refusal, which no test means to
 * pin.
 */
const effectWorded = SchemaIssue.makeFormatterDefault();

/**
 * A check's refusal at a path, in the check's own message.
 */
export const refusalAt = (path: readonly PropertyKey[], message: string) => {
  return effectWorded(
    new SchemaIssue.Pointer(
      path,
      new SchemaIssue.InvalidValue({
        message,
      }),
    ),
  );
};

/**
 * A value at a path outside what a check expects, as the check states it (`a value between 0 and 1`).
 */
export const unexpectedAt = (path: readonly PropertyKey[], expected: string) => {
  return effectWorded(
    new SchemaIssue.Pointer(
      path,
      new SchemaIssue.InvalidValue({
        expected,
      }),
    ),
  );
};

/**
 * A key missing at a path.
 */
export const missingAt = (path: readonly PropertyKey[]) => {
  return effectWorded(new SchemaIssue.Pointer(path, new SchemaIssue.MissingKey(undefined)));
};

/**
 * A value at a path that is not of the type of a node of the schema.
 */
export const mistypedAt = (path: readonly PropertyKey[], ast: SchemaAST.AST) => {
  return effectWorded(new SchemaIssue.Pointer(path, new SchemaIssue.InvalidType(ast)));
};
