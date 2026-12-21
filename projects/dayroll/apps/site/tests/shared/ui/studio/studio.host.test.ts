// @vitest-environment happy-dom

import { TestHost } from '@effect/ui/testing';
import { assert, layer } from '@effect/vitest';
import { Effect, Layer, Option, type Schema, Stream } from 'effect';

import { HostEvents } from '#src/shared/api/host.ts';
import { Message } from '#src/shared/ui/studio/studio-messages.ts';
import { Studio } from '#src/shared/ui/studio/studio.ts';

/**
 * A reply from the frame that owns the app.
 */
const reply = (data: Schema.Json) => {
  return new MessageEvent('message', {
    data,
    source: globalThis.parent,
  });
};

/**
 * A full exchange includes unrelated and malformed messages before the first result.
 */
const events = Stream.make(
  new MessageEvent('message', {
    data: {
      error: 'ignored',
      jsonrpc: '2.0',
    },
  }),
  reply({
    bad: true,
  }),
  reply({
    id: 1,
    jsonrpc: '2.0',
    result: {},
  }),
  reply({
    error: {
      code: 1,
    },
    id: 2,
    jsonrpc: '2.0',
  }),
  reply({
    jsonrpc: '2.0',
    method: 'ui/notifications/tool-result',
    params: {
      structuredContent: {
        actions: [],
        caption: 'Autumn',
        items: [{ action: 'Keep', name: 'Cardigan' }],
        title: 'Outfits',
      },
    },
  }),
);

layer(Layer.succeed(HostEvents, Option.some(events)).pipe(Layer.provideMerge(TestHost.layer())))((it) => {
  it.effect('receives the host result and sends the selected action', () => {
    return Effect.gen(function* () {
      const root = yield* TestHost.mount(Studio, {
        language: 'en',
      });

      yield* TestHost.settle;
      assert.include(root.text(), 'Cardigan');
      root.send(
        Message.RequestedAction({
          text: 'Keep',
        }),
      );
      yield* TestHost.settle;
      assert.include(root.text(), 'Outfits');
    });
  });
});
