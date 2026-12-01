// @vitest-environment happy-dom

import { BrowserHost } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { accessibilityViolations } from '@studio/test-kit/features/views/lib/accessibility.ts';
import { settled } from '@studio/test-kit/features/views/lib/component-views.ts';
import { Array, Effect, MutableRef, Predicate, type Schema } from 'effect';

import { WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import type { OpenLinkRequestSchema } from '#src/shared/client/mcp-apps/mcp-apps-messages.ts';
import { windowBridge } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';
import { STUDIO_ORIGIN } from '#src/shared/model/studio-origin.ts';
import { documentContainer } from '#tests/helpers/document-container.ts';
import { postedMethods } from '#tests/helpers/posted-methods.ts';
import { postedOpenLinks } from '#tests/helpers/posted-open-links.ts';
import { sendFromHost } from '#tests/helpers/sent-from-host.ts';

/**
 * A one-pixel PNG, as the base64 preview the tool result carries.
 */
const PREVIEW_DATA = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/**
 * The `ui/notifications/tool-result` of a tool whose `_meta` carries a result card of the given images.
 */
const toolResultOf = (images: readonly Schema.Json[]) => {
  return {
    jsonrpc: '2.0',
    method: 'ui/notifications/tool-result',
    params: {
      _meta: {
        'studio/resultCard': {
          images,
        },
      },
      structuredContent: {
        status: 'Ready',
      },
    },
  };
};

/**
 * A finished image of a card, with its preview, facts and the absolute URLs of its original and its page.
 */
const finishedImage = (requestId: string) => {
  return {
    created: '2026-11-30T10:15:00.000Z',
    detailsUrl: `${STUDIO_ORIGIN}/results/draft-1/${requestId}`,
    downloadUrl: `${STUDIO_ORIGIN}/download/draft-1/${requestId}`,
    mime: 'image/png',
    preview: {
      data: PREVIEW_DATA,
      mime: 'image/png',
    },
    requestId,
    size: 2_411_724,
    status: 'Ready',
  };
};

/**
 * An image of a card that is still generating.
 */
const pendingImage = (requestId: string) => {
  return {
    requestId,
    status: 'Pending',
  };
};

/**
 * The host frame the widget speaks to, over the test window's message channel.
 */
const hostFrame = windowBridge(globalThis);

/**
 * Mounts the widget in the test document and succeeds with its container once the widget listens to the host.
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
 * The widget with the host's tool result shown, as soon as the card has drawn its images.
 */
const widgetShowing = Effect.fnUntraced(function* (images: readonly Schema.Json[]) {
  const container = yield* mountedWidget;

  yield* sendFromHost(toolResultOf(images));
  yield* settled(() => {
    return Predicate.isNotNull(container.querySelector('article'));
  });

  return container;
});

/**
 * The URLs the widget asked the host to open so far, in order.
 */
const urlsOf = (opened: MutableRef.MutableRef<readonly (typeof OpenLinkRequestSchema.Type)[]>) => {
  return Array.map(MutableRef.get(opened), (request) => {
    return request.params.url;
  });
};

/**
 * The button with the given accessible name in the container; a missing one fails the test loudly.
 */
const buttonNamed = Effect.fnUntraced(function* (container: HTMLElement, name: string) {
  const buttons = Array.fromIterable(container.querySelectorAll('button'));

  const found = Array.findFirst(buttons, (button) => {
    return button.getAttribute('aria-label') === name;
  });

  return yield* Effect.fromOption(found);
});

describe('Widget result card', () => {
  it.live('shows a single result with its header, picture, summary and two buttons', () => {
    return Effect.gen(function* () {
      const container = yield* widgetShowing([finishedImage('request-1')]);

      const picture = container.querySelector('img');
      assert.strictEqual(picture?.getAttribute('src'), `data:image/png;base64,${PREVIEW_DATA}`);
      assert.include(container.textContent, '2.3\u00A0MB · Nov\u00A030,\u00A02026');
      assert.strictEqual(container.querySelector('header')?.textContent, 'Result · FLUX 3 Imagerequest-1');
      assert.strictEqual(container.querySelectorAll('button').length, 2);
    }).pipe(Effect.provideService(McpAppsBridge, hostFrame));
  });

  it.live('shows a group as a grid of its images, each with its own buttons', () => {
    return Effect.gen(function* () {
      const container = yield* widgetShowing([finishedImage('request-1'), finishedImage('request-2'), pendingImage('request-3')]);

      assert.include(container.querySelector('header')?.textContent, 'Group · 3 images · FLUX 3 Image');
      assert.strictEqual(container.querySelectorAll('article').length, 3);
      assert.strictEqual(container.querySelectorAll('img').length, 2);
      assert.strictEqual(container.querySelectorAll('button').length, 4);
    }).pipe(Effect.provideService(McpAppsBridge, hostFrame));
  });

  it.live('shows a pending poll as a status without buttons', () => {
    return Effect.gen(function* () {
      const container = yield* widgetShowing([pendingImage('request-1')]);

      assert.strictEqual(container.querySelector('[role="status"]')?.textContent, 'Pending…');
      assert.strictEqual(container.querySelectorAll('button').length, 0);
    }).pipe(Effect.provideService(McpAppsBridge, hostFrame));
  });

  it.live('asks the host to open the download URL of the original when Download is pressed', () => {
    return Effect.gen(function* () {
      const opened = yield* postedOpenLinks;
      const container = yield* widgetShowing([finishedImage('request-1')]);
      const download = yield* buttonNamed(container, 'Download');

      download.click();
      yield* settled(() => {
        return MutableRef.get(opened).length > 0;
      });

      assert.deepStrictEqual(urlsOf(opened), [`${STUDIO_ORIGIN}/download/draft-1/request-1`]);
    }).pipe(Effect.provideService(McpAppsBridge, hostFrame));
  });

  it.live('asks the host to open the result page when Details is pressed', () => {
    return Effect.gen(function* () {
      const opened = yield* postedOpenLinks;
      const container = yield* widgetShowing([finishedImage('request-1'), finishedImage('request-2')]);
      const details = yield* buttonNamed(container, 'Details image 2');

      details.click();
      yield* settled(() => {
        return MutableRef.get(opened).length > 0;
      });

      assert.deepStrictEqual(urlsOf(opened), [`${STUDIO_ORIGIN}/results/draft-1/request-2`]);
    }).pipe(Effect.provideService(McpAppsBridge, hostFrame));
  });

  it.live('passes axe for a group of finished and pending images', () => {
    return Effect.gen(function* () {
      const container = yield* widgetShowing([finishedImage('request-1'), pendingImage('request-2')]);

      const card = yield* Effect.fromNullishOr(container.querySelector('section'));

      const violations = yield* accessibilityViolations(card);

      assert.deepStrictEqual(violations, []);
    }).pipe(Effect.provideService(McpAppsBridge, hostFrame));
  });
});
