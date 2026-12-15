import { Array, Function, Option, Predicate, Result, Schema, SchemaIssue } from 'effect';

import type { Diagnostic } from '#src/shared/model/diagnostic.ts';

/**
 * The diagnostic of the issue at a path of the decoded value: the path is empty for the value itself.
 */
export type IssueReport = (path: readonly string[]) => Diagnostic;

/**
 * Flattens a schema issue tree into one entry per leaf issue, each with its path.
 */
const leafIssues = SchemaIssue.makeFormatterStandardSchemaV1();

/**
 * The name of one step of an issue's path: a key, or the key of a path segment.
 */
const stepName = (
  step:
    | PropertyKey
    | {
        readonly key: PropertyKey;
      },
) => {
  if (Predicate.hasProperty(step, 'key')) {
    return step.key.toString();
  }

  return step.toString();
};

/**
 * Requires a JSON value to fit a Schema, checking all of it: the decoded value, or one diagnostic per issue found, each
 * taken from the report of the issue's path. This is the one place where schema issues become diagnostics.
 */
export const requireFields = <Fits extends Schema.ConstraintDecoder<unknown>>(schema: Fits, report: IssueReport) => {
  const decode = Schema.decodeUnknownResult(schema, {
    errors: 'all',
  });

  return (value: Schema.Json): Result.Result<Fits['Type'], readonly Diagnostic[]> => {
    return Result.mapError(decode(value), (error) => {
      return Array.map(leafIssues(error.issue).issues, (issue) => {
        return report(Array.map(issue.path ?? [], stepName));
      });
    });
  };
};

/**
 * Requires a JSON value to fit a Schema: the decoded value, or the one diagnostic that says it does not.
 */
export const requireValue = <Fits extends Schema.ConstraintDecoder<unknown>>(schema: Fits) => {
  const decode = Schema.decodeUnknownResult(schema);

  return (value: Schema.Json, wrong: Diagnostic): Result.Result<Fits['Type'], Diagnostic> => {
    return Result.mapError(decode(value), Function.constant(wrong));
  };
};

/**
 * The value of a Schema where a JSON value fits it, else none.
 */
export const valueAs = <Fits extends Schema.ConstraintDecoder<unknown>>(schema: Fits) => {
  const decode = Schema.decodeUnknownOption(schema);

  return (value: Schema.Json): Option.Option<Fits['Type']> => {
    return decode(value);
  };
};

/**
 * Requires an optional value to fit a Schema where it is given: its value, none when it is absent, or the one
 * diagnostic that says it does not fit.
 */
export const requireOptional = <Fits extends Schema.ConstraintDecoder<unknown>>(schema: Fits) => {
  const check = requireValue(schema);

  return (value: Option.Option<Schema.Json>, wrong: Diagnostic): Result.Result<Option.Option<Fits['Type']>, Diagnostic> => {
    return Option.match(value, {
      onNone: () => {
        return Result.succeed(Option.none());
      },
      onSome: (present) => {
        return Result.map(check(present, wrong), Option.some);
      },
    });
  };
};

/**
 * Requires a JSON value to be an object.
 */
export const requireObject = requireValue(Schema.JsonObject);

/**
 * Requires an optional JSON value to be an object where it is given.
 */
export const requireOptionalObject = requireOptional(Schema.JsonObject);
