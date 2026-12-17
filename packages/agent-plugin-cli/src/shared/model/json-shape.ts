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
 * taken from the report of the issue's path. This is the one place where schema issues become diagnostics. The decoder
 * is built once per schema, and the report is given with each value.
 */
export const requireFields = <Fits extends Schema.ConstraintDecoder<unknown>>(schema: Fits) => {
  const decode = Schema.decodeUnknownResult(schema, {
    errors: 'all',
  });

  return (value: Schema.Json, report: IssueReport): Result.Result<Fits['Type'], readonly Diagnostic[]> => {
    return Result.mapError(decode(value), (error) => {
      return Array.map(leafIssues(error.issue).issues, (issue) => {
        return report(Array.map(issue.path ?? [], stepName));
      });
    });
  };
};

/**
 * Requires a JSON value to fit a Schema: the value itself, narrowed rather than rebuilt (a decoded object need not keep
 * its keys in order), or the one diagnostic that says it does not fit.
 */
export const requireValue = <Fits extends Schema.Constraint>(schema: Fits) => {
  const fits = Schema.is(schema);

  return (value: Schema.Json, wrong: Diagnostic): Result.Result<Fits['Type'], Diagnostic> => {
    return Result.liftPredicate(value, fits, Function.constant(wrong));
  };
};

/**
 * A JSON value narrowed to a Schema where it fits it, else none.
 */
export const valueAs = <Fits extends Schema.Constraint>(schema: Fits) => {
  const fits = Schema.is(schema);

  return (value: Schema.Json): Option.Option<Fits['Type']> => {
    return Option.liftPredicate(value, fits);
  };
};

/**
 * Requires an optional value to fit a Schema where it is given: its value, none when it is absent, or the one
 * diagnostic that says it does not fit.
 */
export const requireOptional = <Fits extends Schema.Constraint>(schema: Fits) => {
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
