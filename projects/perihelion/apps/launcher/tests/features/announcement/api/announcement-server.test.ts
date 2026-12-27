import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Layer, Option, Ref, String } from 'effect';
import { HttpClient, HttpClientRequest } from 'effect/http';

import { serveAnnouncements } from '#src/features/announcement/api/announcement-server.ts';
import { AnnouncementId } from '#src/features/announcement/model/announcement.ts';
import { answerFor } from '#tests/helpers/announcement-runs.ts';

/**
 * The ID of the one announcement that is there.
 */
const ID = AnnouncementId.make(String.repeat('0123456789abcdef', 4));

/**
 * Serves the one announcement: gives the port, and what was looked for so far.
 */
const served = Effect.gen(function* () {
  const lookedFor = yield* Ref.make<readonly string[]>([]);

  const port = yield* serveAnnouncements((id, part) => {
    return Effect.as(
      Ref.update(lookedFor, Array.append(`${id}/${part}`)),
      Option.liftPredicate(new TextEncoder().encode(part), () => {
        return id === ID;
      }),
    );
  });

  return {
    lookedFor: Ref.get(lookedFor),
    port: `${port}`,
  };
});

layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici))('serveAnnouncements', (it) => {
  it.effect('answers with each part of an announcement as a sound', () => {
    return Effect.gen(function* () {
      const { port } = yield* served;
      const greeting = yield* answerFor(port, `/${ID}/greeting.wav`);
      const welcome = yield* answerFor(port, `/${ID}/welcome.wav`);

      assert.deepStrictEqual(greeting, {
        status: 200,
        text: 'greeting',
        type: 'audio/wav',
      });
      assert.strictEqual(welcome.text, 'welcome');
    });
  });

  it.effect.each([
    { path: '/' },
    {
      path: `/${ID}`,
    },
    {
      path: `/${ID}/`,
    },
    {
      path: `/${ID}/greeting`,
    },
    {
      path: `/${ID}/other.wav`,
    },
    {
      path: `/${ID}/greeting.wav/more`,
    },
    {
      path: `/${String.toUpperCase(ID)}/greeting.wav`,
    },
    {
      path: `/${ID}0/greeting.wav`,
    },
    { path: '/reports.json' },
    { path: '/../reports.json' },
    { path: '/..%2Freports.json/greeting.wav' },
    {
      path: `/${ID}/..%2F..%2Freports.json`,
    },
    {
      path: `/${ID}/%2Fetc%2Fpasswd`,
    },
    { path: '/%2Fetc/greeting.wav' },
    { path: '/%00/greeting.wav' },
    { path: '/%E0%A4%A/greeting.wav' },
  ])('refuses $path before it looks for anything', ({ path }) => {
    return Effect.gen(function* () {
      const { lookedFor, port } = yield* served;
      const { status, text } = yield* answerFor(port, path);
      const looked = yield* lookedFor;

      assert.include([400, 404], status);
      assert.strictEqual(text, '');
      assert.deepStrictEqual(looked, []);
    });
  });

  it.effect('refuses an ID nobody was given', () => {
    return Effect.gen(function* () {
      const { port } = yield* served;
      const { status } = yield* answerFor(port, `/${String.repeat('f', 64)}/greeting.wav`);

      assert.strictEqual(status, 404);
    });
  });

  it.effect.each([
    {
      headers: {
        'sec-fetch-site': 'cross-site',
      },
      what: 'a page of a browser',
    },
    {
      headers: {
        origin: 'https://example.com',
      },
      what: 'a script of another page',
    },
    {
      headers: {
        host: 'example.com',
      },
      what: 'a page whose own name leads here',
    },
  ])('refuses $what', ({ headers }) => {
    return Effect.gen(function* () {
      const { lookedFor, port } = yield* served;
      const { status } = yield* answerFor(port, `/${ID}/greeting.wav`, headers);
      const looked = yield* lookedFor;

      assert.strictEqual(status, 404);
      assert.deepStrictEqual(looked, []);
    });
  });

  it.effect('takes nothing', () => {
    return Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient;
      const { port } = yield* served;
      const { status } = yield* httpClient.execute(HttpClientRequest.post(`http://127.0.0.1:${port}/${ID}/greeting.wav`));

      assert.strictEqual(status, 404);
    });
  });
});
