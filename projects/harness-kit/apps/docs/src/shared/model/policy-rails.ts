import { Array } from 'effect';

import { POLICY_AREAS } from '#src/shared/model/reference/policy-areas.ts';

/**
 * How many rails the homepage's backdrop runs.
 */
const RAIL_COUNT = 5;

/**
 * Every built-in Policy, in the order the areas list them.
 */
const NAMES = Array.flatMap(POLICY_AREAS, (area) => {
  return area.policies;
});

/**
 * The names each rail of the homepage's backdrop carries: every built-in Policy, dealt round the rails in turn, so each
 * rail mixes the areas.
 */
export const RAILS: readonly (readonly string[])[] = Array.makeBy(RAIL_COUNT, (rail) => {
  return Array.filter(NAMES, (_name, index) => {
    return index % RAIL_COUNT === rail;
  });
});
