import { describe, it } from '@effect/vitest';
import { Array, Effect, MutableRef, Predicate } from 'effect';
import { expect } from 'vite-plus/test';

import { generationPath, ORIGIN } from './helpers/addresses.ts';
import { type GroupMember, readyGroup, setup } from './helpers/bulk.ts';
import { imageResponse, isStatusCheck, readyStatus } from './helpers/provider.ts';
import type { Studio } from './helpers/studio.ts';
import { responseBytes } from './helpers/transport.ts';

/**
 * The download path of a ready group member; a member without a download fails the test loudly.
 */
const downloadPathOf = (item: GroupMember) => {
  return Effect.map(Effect.fromNullishOr(item.download_url), (url) => {
    return new URL(url).pathname;
  });
};

/**
 * Provider answer that rate-limits the first status check, reports every later one as ready and serves the result image otherwise.
 */
const rateLimitedOnce = (fixture: Studio, checks: MutableRef.MutableRef<number>, url: string) => {
  if (!isStatusCheck(url)) {
    return imageResponse(fixture.state.result);
  }

  if (MutableRef.incrementAndGet(checks) === 1) {
    return new Response('', { status: 429 });
  }

  return readyStatus();
};

/**
 * Rate-limits the first status check and reports every later one as ready.
 */
const failFirstStatusCheck = (fixture: Studio) => {
  const checks = MutableRef.make(0);
  fixture.fetch.mockImplementation((input) => {
    return Effect.runPromise(
      Effect.sync(() => {
        return rateLimitedOnce(fixture, checks, new Request(input).url);
      }),
    );
  });
};

describe('Bulk progress and grouping', () => {
  it.effect('lists one group instead of its individual members', () => {
    return Effect.gen(function* () {
      const { fixture } = yield* setup(3);
      expect((yield* fixture.tool('compose_generations')).generations).toStrictEqual([expect.objectContaining({ kind: 'bulk' })]);
    });
  });

  it.effect('groups draft history as well as the library', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(3);
      expect((yield* fixture.tool('compose_history', { draft_id: ref.draft_id })).generations).toHaveLength(1);
    });
  });

  it.effect('gives the group one detail page URL', () => {
    return Effect.gen(function* () {
      const { group, ref } = yield* setup(4);
      expect(group.view_url).toBe(ORIGIN + generationPath('batches', ref));
    });
  });

  it.effect('does not contact BFL when reading bulk status', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      fixture.fetch.mockClear();
      yield* fixture.tool('compose_bulk_status', ref);
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });

  it.effect('never submits queued slots while polling', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      yield* fixture.tool('compose_poll_bulk', ref);
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(3);
    });
  });

  it.effect('records successful member results independently', () => {
    return Effect.gen(function* () {
      const { state } = yield* readyGroup(3);
      expect(state.counts.ready).toBe(3);
    });
  });

  it.effect('advances through more than one polling window', () => {
    return Effect.gen(function* () {
      const { args, fixture, ref } = yield* setup(6);
      yield* fixture.tool('compose_generate_bulk', args);
      MutableRef.set(fixture.state.ready, true);
      const first = yield* fixture.tool('compose_poll_bulk', ref);
      const second = yield* fixture.tool('compose_poll_bulk', { ...ref, poll_cursor: first.next_poll_cursor });
      expect(second.counts.ready).toBe(6);
    });
  });

  it.effect('preserves successful items when one provider status check fails', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(3);
      failFirstStatusCheck(fixture);
      expect((yield* fixture.tool('compose_poll_bulk', ref)).counts.ready).toBe(2);
    });
  });

  it.effect('keeps bulk prompts out of repeated MCP progress payloads', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      const result = yield* fixture.call('compose_bulk_status', ref);
      expect(Predicate.hasProperty(result.structuredContent, 'prompt_details')).toBe(false);
    });
  });

  it.effect('offers an untouched original download for each ready member', () => {
    return Effect.gen(function* () {
      const { fixture, state } = yield* readyGroup(1);
      const member = yield* Effect.fromOption(Array.head(state.items));
      const path = yield* downloadPathOf(member);
      const response = yield* fixture.get(path);
      const bytes = yield* responseBytes(response);
      expect(bytes).toStrictEqual(fixture.state.result);
    });
  });

  it.effect('makes the first ready item the group cover', () => {
    return Effect.gen(function* () {
      const { fixture, state } = yield* readyGroup(1);
      const { generations } = yield* fixture.tool('compose_generations');
      const cover = yield* Effect.fromOption(Array.head(generations));
      const member = yield* Effect.fromOption(Array.head(state.items));
      expect(cover.image_url).toContain(member.request_id);
    });
  });

  it.effect('renders a private shared detail page', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      expect((yield* fixture.get(generationPath('batches', ref))).headers.get('cache-control')).toBe('private, no-store');
    });
  });

  it.effect('does not let another user open the group page', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      expect((yield* fixture.get(generationPath('batches', ref), { user: 'bob' })).status).toBe(404);
    });
  });

  it.effect('rejects treating a group ID as an individual generation', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      fixture.fetch.mockClear();
      yield* fixture.call('compose_generate', ref);
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });
});
