import { describe, it } from '@effect/vitest';
import { Array, Effect, Predicate } from 'effect';
import { expect } from 'vite-plus/test';

import { generationPath, ORIGIN } from '#tests/helpers/addresses.ts';
import { readyGroup, setup, type WireGroupMember } from '#tests/helpers/group-scenarios.ts';
import { responseBytes } from '#tests/helpers/response-bodies.ts';

/**
 * The download path of a ready group member; a member without a download fails the test loudly.
 */
const downloadPathOf = (item: WireGroupMember) => {
  return Effect.map(Effect.fromNullishOr(item.download_url), (url) => {
    return new URL(url).pathname;
  });
};

describe('Generation group tools and pages', () => {
  it.effect('authorizes ownership before submitting a group', () => {
    return Effect.gen(function* () {
      const { args, fixture } = yield* setup(4);
      fixture.fetch.mockClear();
      yield* fixture.call('compose_generate_bulk', args, 'bob');
      expect(fixture.fetch).toHaveBeenCalledTimes(0);
    });
  });

  it.effect('gives the group one detail page URL', () => {
    return Effect.gen(function* () {
      const { group, ref } = yield* setup(4);
      expect(group.view_url).toBe(ORIGIN + generationPath('batches', ref));
    });
  });

  it.effect('keeps group prompts out of repeated MCP progress payloads', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      const result = yield* fixture.call('compose_bulk_status', ref);
      expect(Predicate.hasProperty(result.structuredContent, 'prompt_details')).toBe(false);
    });
  });

  it.effect('answers a group without a ready member without a cover', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);
      const result = yield* fixture.call('compose_bulk_status', ref);
      expect(Predicate.hasProperty(result.structuredContent, 'cover_request_id')).toBe(false);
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

  it.effect('presents the first ready member as the group cover', () => {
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
});
