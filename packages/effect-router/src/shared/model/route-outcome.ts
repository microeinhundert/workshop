/**
 * What a handler did, as the route's component reads it: the value it gave, or the failure it declared, encoded by its
 * schema. A plain object, since React Router carries plain data from the server to the page and no class.
 */
export type RouteOutcome<Value, Failure> =
  | {
      readonly failure: Failure;
      readonly kind: 'failed';
    }
  | {
      readonly kind: 'done';
      readonly value: Value;
    };

/**
 * The outcome of a handler that gave a value.
 */
export const outcomeDone = <Value>(value: Value): RouteOutcome<Value, never> => {
  return {
    kind: 'done',
    value,
  };
};

/**
 * The outcome of a handler that failed as it declared.
 */
export const outcomeFailed = <Failure>(failure: Failure): RouteOutcome<never, Failure> => {
  return {
    failure,
    kind: 'failed',
  };
};
