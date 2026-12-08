import type { Schema } from 'effect';

/**
 * A response of a status with a JSON body, as GitHub's REST API and the npm registry answer.
 */
export const jsonResponse = (status: number, body: Schema.Json, headers: { readonly [Name in string]: string } = {}) => {
  return Response.json(body, {
    headers,
    status,
  });
};
