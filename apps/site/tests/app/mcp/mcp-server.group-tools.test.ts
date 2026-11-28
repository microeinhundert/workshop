import { assert, describe, it } from '@effect/vitest';
import { assertInclude } from '@effect/vitest/utils';
import { firstOf } from '@studio/test-kit/first-of.ts';
import { forgetCalls } from '@studio/test-kit/scripted-operation.ts';
import { Array, Effect, Predicate, Struct } from 'effect';
import { Url } from 'effect/http';

import { generationPath, ORIGIN } from '#tests/helpers/addresses.ts';
import { readyGroup, setup, type WireGroupMember } from '#tests/helpers/group-scenarios.ts';
import { responseBytes, responseText } from '#tests/helpers/response-bodies.ts';

/**
 * The download path of a ready group member; a member without a download fails the test loudly.
 */
const downloadPathOf = (item: WireGroupMember) => {
  return Effect.fromNullishOr(item.downloadUrl).pipe(
    Effect.flatMap((url) => {
      return Effect.fromResult(Url.fromString(url));
    }),
    Effect.map((url) => {
      return url.pathname;
    }),
  );
};

describe('Generation group tools and pages', () => {
  it.effect('authorizes ownership before submitting a group', () => {
    return Effect.gen(function* () {
      const { args, fixture } = yield* setup(4);
      forgetCalls(fixture.fetch);

      yield* fixture.call('compose_generate_group', args, 'bob');

      assert.lengthOf(fixture.requests(''), 0);
    });
  });

  it.effect('records a started group on its draft as the submitted request', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(2);

      const draft = yield* fixture.tool('compose_draft_state', {
        draftId: ref.draftId,
      });

      assert.strictEqual(draft.lastJob, ref.requestId);
      assert.strictEqual(draft.awaiting, 'result');
    });
  });

  it.effect('submits an individual generation from a draft that started a group', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(2);

      const single = {
        draftId: ref.draftId,
        requestId: 'single-after-group',
      };

      yield* fixture.tool('compose_generate', single);

      const draft = yield* fixture.tool('compose_draft_state', {
        draftId: ref.draftId,
      });

      assert.strictEqual(draft.lastJob, single.requestId);
    });
  });

  it.effect('gives the group one detail page URL', () => {
    return Effect.gen(function* () {
      const { group, ref } = yield* setup(4);

      assert.strictEqual(group.viewUrl, ORIGIN + generationPath('groups', ref));
    });
  });

  it.effect('keeps group prompts out of repeated MCP progress payloads', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);

      const result = yield* fixture.call('compose_group_status', ref);

      assert.isFalse(Predicate.hasProperty(result.structuredContent, 'promptDetails'));
    });
  });

  it.effect('answers a group without a ready member without a cover', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);

      const result = yield* fixture.call('compose_group_status', ref);

      assert.isFalse(Predicate.hasProperty(result.structuredContent, 'coverRequestId'));
    });
  });

  it.effect('repeats a group member into its group and lists how each member joined', () => {
    return Effect.gen(function* () {
      const { fixture, state } = yield* readyGroup(1);
      const member = yield* firstOf(state.items);

      const repeat = yield* fixture.tool('compose_repeat', {
        draftId: member.draftId,
        repeatRequestId: 'repeat-1',
        requestId: member.requestId,
      });

      const group = yield* fixture.tool('compose_group_status', Struct.pick(state, ['draftId', 'requestId']));
      assert.strictEqual(repeat.groupId, state.requestId);
      assert.deepStrictEqual(
        Array.map(group.items, (item) => {
          return `${item.requestId}: ${item.origin ?? 'alone'}${item.repeatOf === undefined ? '' : ` of ${item.repeatOf}`}`;
        }),
        [`${member.requestId}: bulk`, `repeat-1: repeat of ${member.requestId}`],
      );
    });
  });

  it.effect('offers an untouched original download for each ready member', () => {
    return Effect.gen(function* () {
      const { fixture, state } = yield* readyGroup(1);
      const member = yield* firstOf(state.items);
      const path = yield* downloadPathOf(member);

      const response = yield* fixture.get(path);

      const bytes = yield* responseBytes(response);
      assert.deepStrictEqual(bytes, fixture.state.result);
    });
  });

  it.effect('presents the first ready member as the group cover', () => {
    return Effect.gen(function* () {
      const { fixture, state } = yield* readyGroup(1);

      const page = yield* fixture.tool('compose_generations');

      const cover = yield* firstOf(page.generations);
      const member = yield* firstOf(state.items);
      assertInclude(cover.imageUrl, member.requestId);
    });
  });

  it.effect('renders a private shared detail page', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);

      const response = yield* fixture.get(generationPath('groups', ref));

      assert.strictEqual(response.headers.get('cache-control'), 'private, no-store');
    });
  });

  it.effect('renders a deep link to an image of the group with the viewer open on it, without shipping the page props', () => {
    return Effect.gen(function* () {
      const { fixture, ref, state } = yield* readyGroup(2);
      const member = yield* firstOf(state.items);

      const response = yield* fixture.get(`${generationPath('groups', ref)}?image=${member.draftId}-${member.requestId}`);

      const page = yield* responseText(response);

      assert.strictEqual(response.status, 200);
      assert.match(page, /<dialog[^>]*id="viewer"/u);
      assert.notInclude(page, '"~props"');
    });
  });

  it.effect('answers another user the group page with a 404 that shows it as not found, without the group', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* setup(4);

      const response = yield* fixture.get(generationPath('groups', ref), {
        user: 'bob',
      });

      const page = yield* responseText(response);

      assert.strictEqual(response.status, 404);
      assert.match(page, /<p role="alert">[^<]*not found[^<]*<\/p>/iu);
      assert.notInclude(page, 'id="group-summary"');
    });
  });
});
