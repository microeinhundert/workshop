// @vitest-environment happy-dom

import { BrowserHost } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { settled } from '@studio/test-kit/features/views/lib/component-views.ts';
import { Effect, MutableRef, pipe, Predicate, String } from 'effect';

import { WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import type { DraftCardSchema } from '#src/features/drafts/model/draft-card.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import { windowBridge } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';
import { documentContainer } from '#tests/helpers/document-container.ts';
import { ATTACHED_DRAFT_CARD, EMPTY_DRAFT_CARD, SHARE_ALIKE_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { postedMethods } from '#tests/helpers/posted-methods.ts';
import { sendFromHost } from '#tests/helpers/sent-from-host.ts';

/**
 * The `ui/notifications/tool-result` of a tool whose result no card shows.
 */
const UNSHOWN_RESULT = {
  jsonrpc: '2.0',
  method: 'ui/notifications/tool-result',
  params: {
    structuredContent: {
      status: 'ok',
    },
  },
};

/**
 * The host frame the widget speaks to, over the test window's message channel.
 */
const hostFrame = windowBridge(globalThis);

/**
 * Mounts the widget in the test document, as the widget's entry module does, and succeeds with its container once the
 * widget listens to the host, which its `ui/initialize` request shows.
 */
const mountedWidget = Effect.gen(function* () {
  const posted = yield* postedMethods;
  const container = yield* documentContainer;

  yield* BrowserHost.mountEffect(WidgetApp, {}, container);
  yield* settled(() => {
    return MutableRef.get(posted).includes('ui/initialize');
  });

  return container;
});

/**
 * Mounts the widget, sends it the tool result of a draft and succeeds with its container once the draft card shows.
 */
const shownDraft = Effect.fnUntraced(function* (card: typeof DraftCardSchema.Type) {
  const container = yield* mountedWidget;

  const result = yield* toolResultOf(card);

  yield* sendFromHost(result);

  yield* settled(() => {
    return Predicate.isNotNull(container.querySelector('section[aria-label="Draft"]'));
  });

  return container;
});

/**
 * What the widget shows, as text.
 */
const shownIn = (container: HTMLElement) => {
  return container.textContent;
};

describe('Widget app', () => {
  it.live('waits for the tool result of the host', () => {
    return Effect.gen(function* () {
      const container = yield* mountedWidget;

      assert.include(shownIn(container), 'Waiting');
    }).pipe(Effect.provideService(McpAppsBridge, hostFrame));
  });

  it.live('shows a draft without attachments as two stand-ins and what it still needs', () => {
    return Effect.gen(function* () {
      const container = yield* shownDraft(EMPTY_DRAFT_CARD);

      assert.lengthOf(container.querySelectorAll('img'), 0);
      assert.include(shownIn(container), 'draft-7');
      assert.include(shownIn(container), 'No prompt yet');
      assert.include(shownIn(container), 'Scene photo still needed');
      assert.include(shownIn(container), 'Person photo still needed');
    }).pipe(Effect.provideService(McpAppsBridge, hostFrame));
  });

  it.live('shows the thumbnails, the prompt and the chosen options of a draft with a scene and a person', () => {
    return Effect.gen(function* () {
      const container = yield* shownDraft(ATTACHED_DRAFT_CARD);

      assert.lengthOf(container.querySelectorAll('img'), 2);
      assert.include(shownIn(container), 'Edit image 1 by replacing the person with the person from image 2.');
      assert.include(shownIn(container), 'Walk through');
      assert.include(shownIn(container), 'Both photos are attached. Next: Pose.');
      assert.notInclude(shownIn(container), 'Share-alike');
    }).pipe(Effect.provideService(McpAppsBridge, hostFrame));
  });

  it.live('warns about the share-alike licence of a snapshot scene beside its attribution', () => {
    return Effect.gen(function* () {
      const container = yield* shownDraft(SHARE_ALIKE_DRAFT_CARD);

      assert.include(shownIn(container), 'Ada Example / Wikimedia Commons');
      assert.include(container.querySelector('[role="note"]')?.textContent, 'share-alike obligations');
    }).pipe(Effect.provideService(McpAppsBridge, hostFrame));
  });

  it.live.each([
    {
      card: EMPTY_DRAFT_CARD,
      draft: 'without attachments',
    },
    {
      card: SHARE_ALIKE_DRAFT_CARD,
      draft: 'with a share-alike snapshot scene',
    },
  ])('draws a draft $draft without accessibility violations', ({ card }) => {
    return Effect.gen(function* () {
      const container = yield* shownDraft(card);

      const violations = yield* accessibilityViolations(container);

      assert.deepStrictEqual(violations, []);
    }).pipe(Effect.provideService(McpAppsBridge, hostFrame));
  });

  it.live('keeps waiting when the host sends a result no card shows', () => {
    return Effect.gen(function* () {
      const container = yield* mountedWidget;

      yield* sendFromHost(UNSHOWN_RESULT);
      yield* settled(() => {
        return !pipe(shownIn(container), String.includes('Waiting'));
      });

      assert.include(shownIn(container), 'Waiting');
    }).pipe(Effect.provideService(McpAppsBridge, hostFrame));
  });
});
