import { Context, Effect, Function, MutableRef, Option, Predicate, Schema, Stream } from 'effect';

import { Sheet } from '#src/shared/model/sheet.ts';

/**
 * Only messages from the embedding parent can supply a result.
 */
const decode = Schema.decodeUnknownOption(
  Schema.Struct({
    error: Schema.optionalKey(Schema.Json),
    id: Schema.optionalKey(Schema.Int),
    jsonrpc: Schema.Literal('2.0'),
    method: Schema.optionalKey(Schema.String),
    params: Schema.optionalKey(
      Schema.Struct({
        structuredContent: Sheet,
      }),
    ),
    result: Schema.optionalKey(Schema.Json),
  }),
);

/**
 * Each follow-up has its own request ID after the initialization call.
 */
const sequence = MutableRef.make(2);

/**
 * User actions become follow-up messages, never direct generation calls.
 */
export const send = (text: string) => {
  return Effect.sync(() => {
    globalThis.parent.postMessage(
      {
        id: MutableRef.getAndIncrement(sequence),
        jsonrpc: '2.0',
        method: 'ui/message',
        params: {
          content: [
            {
              text,
              type: 'text',
            },
          ],
          role: 'user',
        },
      },
      '*',
    );
  });
};

/**
 * Start the MCP Apps handshake only in the embedded document.
 */
const initialize = Effect.sync(() => {
  globalThis.parent.postMessage(
    {
      id: 1,
      jsonrpc: '2.0',
      method: 'ui/initialize',
      params: {
        appCapabilities: {},
        appInfo: {
          name: 'Dayroll',
          version: '1.1.0',
        },
        protocolVersion: '2026-01-26',
      },
    },
    '*',
  );
});

/**
 * Tell the host that it can send the first tool result.
 */
const acknowledge = () => {
  globalThis.parent.postMessage(
    {
      jsonrpc: '2.0',
      method: 'ui/notifications/initialized',
    },
    '*',
  );
};

/**
 * Supply parent messages only when the document runs inside a host frame.
 */
export const HostEvents = Context.Reference<Option.Option<Stream.Stream<MessageEvent>>>('Dayroll/HostEvents', {
  defaultValue: Function.constant(Option.none()),
});

/**
 * Subscribe before responding to the host. A standalone document never starts a handshake.
 */
export const messages = Stream.unwrap(
  Effect.map(HostEvents, (events) => {
    if (Option.isNone(events)) {
      return Stream.empty;
    }

    return events.value.pipe(
      Stream.onStart(initialize),
      Stream.filter((event) => {
        return event.source === globalThis.parent;
      }),
      Stream.map((event) => {
        return decode(event.data);
      }),
      Stream.filter(Option.isSome),
      Stream.tap(({ value }) => {
        return Effect.sync(() => {
          if (value.id === 1 && Predicate.isNotUndefined(value.result)) {
            acknowledge();
          }
        });
      }),
      Stream.map(({ value }) => {
        return value;
      }),
    );
  }),
);

/**
 * Report permission denial to the view so the original text remains available.
 */
export const copy = (text: string) => {
  return Effect.tryPromise({
    catch: Function.constant(text),
    try: () => {
      return navigator.clipboard.writeText(text);
    },
  });
};
