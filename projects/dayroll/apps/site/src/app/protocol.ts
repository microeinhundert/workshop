import { Effect, Function, Match, Option, Result, Schema, String } from 'effect';

import { invoke, resource, tools } from '#src/app/tools.ts';
import type { Account } from '#src/features/profiles/api/database.ts';

/**
 * JSON-RPC request IDs originate in the client.
 */
const Envelope = Schema.Struct({
  id: Schema.optionalKey(Schema.Union([Schema.String, Schema.Finite, Schema.Null])),
  method: Schema.String,
  params: Schema.optionalKey(
    Schema.Struct({
      arguments: Schema.optionalKey(Schema.Json),
      name: Schema.optionalKey(Schema.String),
      protocolVersion: Schema.optionalKey(Schema.String),
      uri: Schema.optionalKey(Schema.String),
    }),
  ),
});

/**
 * Reject invalid envelopes before dispatching to any storage operation.
 */
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(Envelope));

/**
 * Both discovery protocols advertise the same tools and resources.
 */
const capabilities = {
  resources: {},
  tools: {},
};

/**
 * The discovery results are constant across requests.
 */
const discover = Effect.succeedSome({
  capabilities,
  supportedVersions: ['2026-07-28'],
});

/**
 * The host reads only the document advertised by resources/list.
 */
const readResource = (uri: string | undefined, html: string) => {
  if (uri !== resource.uri) {
    return Effect.succeedNone;
  }

  return Effect.succeedSome({
    contents: [
      {
        ...resource,
        text: html,
      },
    ],
  });
};

/**
 * Negotiate the protocol version with older MCP clients.
 */
const initialize = (protocolVersion: string | undefined) => {
  return Effect.succeedSome({
    capabilities,
    protocolVersion,
    serverInfo: {
      name: 'Dayroll',
      version: '1.1.0',
    },
  });
};

/**
 * Tools and resources are shared across callers.
 */
const toolList = Effect.succeedSome({
  tools,
});

/**
 * Only one resource implements the embedded view.
 */
const resourceList = Effect.succeedSome({
  resources: [resource],
});

/**
 * Route a decoded request without exposing bindings to the caller.
 */
const dispatch = (account: Account, call: typeof Envelope.Type, html: string) => {
  const { method, params } = call;

  return Match.value(method).pipe(
    Match.when('tools/call', () => {
      return invoke(account, params?.name ?? '', params?.arguments ?? {});
    }),
    Match.when('server/discover', Function.constant(discover)),
    Match.when('initialize', () => {
      return initialize(params?.protocolVersion);
    }),
    Match.when('ping', Function.constant(Effect.succeedSome({}))),
    Match.when('tools/list', Function.constant(toolList)),
    Match.when('resources/list', Function.constant(resourceList)),
    Match.when('resources/read', () => {
      return readResource(params?.uri, html);
    }),
    Match.orElse(Function.constant(Effect.succeedNone)),
  );
};

/**
 * A correlated JSON-RPC response.
 */
interface Reply {
  readonly error?: {
    readonly code: number;
    readonly message: string;
  };
  readonly id: typeof Envelope.Type.id;
  readonly result?: object;
}

/**
 * Profile data must never be reused by an intermediary.
 */
const json = (response: Reply) => {
  return Response.json(
    {
      jsonrpc: '2.0',
      ...response,
    },
    {
      headers: {
        'cache-control': 'private, no-store',
      },
    },
  );
};

/**
 * Translate domain failures into protocol replies without serializing their cause.
 */
const reply = Effect.fnUntraced(function* (account: Account, call: typeof Envelope.Type, html: string) {
  const id = call.id ?? null;
  const result = yield* Effect.result(dispatch(account, call, html));

  if (Result.isFailure(result)) {
    return json({
      error: {
        code: -32_603,
        message: 'Unable to process request. Reload before retrying.',
      },
      id,
    });
  }

  if (Option.isNone(result.success)) {
    return json({
      error: {
        code: -32_601,
        message: 'Unknown operation',
      },
      id,
    });
  }

  return json({
    id,
    result: result.success.value,
  });
});

/**
 * Preserve request IDs on all replies and keep database errors private.
 */
export const respond = Effect.fnUntraced(function* (account: Account, body: string, html: string) {
  const request = decode(body);

  if (Option.isNone(request)) {
    return json({
      error: {
        code: -32_600,
        message: 'Invalid request',
      },
      id: null,
    });
  }

  const call = request.value;

  if (String.startsWith(call.method, 'notifications/')) {
    return new Response(null, {
      status: 202,
    });
  }

  return yield* reply(account, call, html);
});
