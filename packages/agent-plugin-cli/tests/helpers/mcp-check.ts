import { Effect, type Schema } from 'effect';

import { checkMcpServers } from '#src/features/chatgpt/model/mcp-rules.ts';
import type { Target } from '#src/features/plugin/model/check-options.ts';
import { type SnapshotContent, snapshotOf } from '#tests/helpers/plugin-snapshot.ts';

/**
 * An HTTPS URL that passes.
 */
export const URL_OK = 'https://mcp.example.com';

/**
 * The OAuth endpoints that pass.
 */
export const ENDPOINTS = {
  authorizationUrl: 'https://auth.example.com/authorize',
  tokenUrl: 'https://auth.example.com/token',
};

/**
 * The authentication of a server, wrapped where the rules read it.
 */
export const withAuth = (auth: Schema.Json): Schema.Json => {
  return {
    extensions: {
      'com.openai': {
        auth,
      },
    },
    url: URL_OK,
  };
};

/**
 * Checks an `mcp.json` that holds the given content.
 */
export const checkContent = (content: SnapshotContent, target: Target = 'package') => {
  return Effect.map(
    snapshotOf({
      'mcp.json': content,
    }),
    (snapshot) => {
      return checkMcpServers(snapshot, 'mcp.json', target);
    },
  );
};

/**
 * Checks an `mcp.json` that holds one server named `main`.
 */
export const checkServer = (server: Schema.Json, target: Target = 'package') => {
  return checkContent(
    {
      mcpServers: {
        main: server,
      },
    },
    target,
  );
};
