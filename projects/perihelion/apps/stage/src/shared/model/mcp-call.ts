/**
 * One call of a tool of the editor's MCP server: the tool's name and its arguments as JSON text.
 */
export interface McpCall {
  readonly arguments: string;
  readonly tool: string;
}
