// @vitest-environment happy-dom

import { BrowserHost } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { settled } from '@studio/test-kit/features/views/lib/component-views.ts';
import { Array, Effect, MutableRef, Predicate } from 'effect';

import { WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import { DraftCardSchema } from '#src/features/drafts/model/draft-card.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import { windowBridge } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';
import { documentContainer } from '#tests/helpers/document-container.ts';
import { ATTACHED_DRAFT_CARD, toolResultOf } from '#tests/helpers/draft-cards.ts';
import { postedMethods } from '#tests/helpers/posted-methods.ts';
import { sendFromHost } from '#tests/helpers/sent-from-host.ts';

/**
 * A draft with a scene and a person whose thumbnails could not be prepared, so its card carries none.
 */
const UNPREVIEWED_DRAFT_CARD = DraftCardSchema.make({
  ...ATTACHED_DRAFT_CARD,
  thumbnails: [],
});

/**
 * Mounts the widget, sends it the tool result of the draft and succeeds with its container once the card shows.
 */
const shownDraft = Effect.gen(function* () {
  const posted = yield* postedMethods;
  const container = yield* documentContainer;

  yield* BrowserHost.mountEffect(WidgetApp, {}, container);
  yield* settled(() => {
    return MutableRef.get(posted).includes('ui/initialize');
  });

  const result = yield* toolResultOf(UNPREVIEWED_DRAFT_CARD);

  yield* sendFromHost(result);

  yield* settled(() => {
    return Predicate.isNotNull(container.querySelector('section[aria-label="Draft"]'));
  });

  return container;
});

describe('Draft card without thumbnails', () => {
  it.live('says the attached images have no preview instead of drawing them', () => {
    return Effect.gen(function* () {
      const container = yield* shownDraft;

      const notes = Array.filter(container.querySelectorAll('div'), (element) => {
        return element.textContent === 'Preview unavailable';
      });

      assert.lengthOf(container.querySelectorAll('img'), 0);
      assert.lengthOf(notes, 2);
    }).pipe(Effect.provideService(McpAppsBridge, windowBridge(globalThis)));
  });
});
