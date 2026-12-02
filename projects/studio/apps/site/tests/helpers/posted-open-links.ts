import { Array, Effect, Function, MutableRef, Option, Schema } from 'effect';

import { OpenLinkRequestSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';

/**
 * Decodes a message as a `ui/open-link` request.
 */
const decodeOpenLink = Schema.decodeUnknownOption(OpenLinkRequestSchema);

/**
 * Records every `ui/open-link` request a message event carries into the list.
 */
const recordingOpenLinksInto = (posted: MutableRef.MutableRef<readonly (typeof OpenLinkRequestSchema.Type)[]>) => {
  return (event: MessageEvent) => {
    Option.match(decodeOpenLink(event.data), {
      onNone: Function.constVoid,
      onSome: (request) => {
        MutableRef.update(posted, Array.append(request));
      },
    });
  };
};

/**
 * The `ui/open-link` requests posted to the test window, in order, which is where a widget's requests to its parent
 * land in the test document, since the window is its own parent there; listens until the test's scope closes.
 */
export const postedOpenLinks = Effect.gen(function* () {
  const posted = MutableRef.make<readonly (typeof OpenLinkRequestSchema.Type)[]>([]);
  const listener = recordingOpenLinksInto(posted);

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      globalThis.addEventListener('message', listener);
    }),
    () => {
      return Effect.sync(() => {
        globalThis.removeEventListener('message', listener);
      });
    },
  );

  return posted;
});
