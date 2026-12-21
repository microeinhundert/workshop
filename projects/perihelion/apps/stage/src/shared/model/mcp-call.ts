import { Schema } from 'effect';

import { refusedAsForm } from '#src/shared/model/text-form.ts';

/**
 * The arguments of a tool call as the command line takes them: JSON text of an object, decoded so that text which is
 * not one is refused before the client starts, and encoded again as the compact JSON the client is given.
 */
export const McpArguments = Schema.fromJsonString(Schema.JsonObject).pipe(refusedAsForm('a JSON object, such as {"name": "Spot"}'));

/**
 * One call of a tool of the editor's MCP server: the tool's name and its arguments as JSON text.
 */
export interface McpCall {
  readonly arguments: string;
  readonly tool: string;
}
