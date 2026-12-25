import { Duration } from 'effect';

/**
 * The port the editor serves Epic's MCP server on (the `ModelContextProtocol` plugin, Streamable HTTP at `/mcp` on
 * 127.0.0.1): the one the repository's `.mcp.json` and `.codex/config.toml` name for the `unreal-editor` server, so
 * an agent's session reaches the editor that `npm run unreal:editor` opens.
 */
export const EDITOR_MCP_PORT = 8111;

/**
 * How long a wait for the MCP server lasts: the editor's first start compiles shaders for minutes before the server
 * answers.
 */
export const EDITOR_MCP_WAIT = Duration.minutes(15);

/**
 * The switches that start the MCP server with the editor, on {@link EDITOR_MCP_PORT}.
 */
export const EDITOR_MCP_SWITCHES = ['-ModelContextProtocolStartServer', `-ModelContextProtocolPort=${EDITOR_MCP_PORT}`];
