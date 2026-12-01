// @vitest-environment happy-dom

import { BrowserHost } from '@effect/ui/html';
import { assert, describe, it } from '@effect/vitest';
import { settled } from '@studio/test-kit/features/views/lib/component-views.ts';
import { Effect, MutableRef, pipe, String } from 'effect';

import { WidgetApp } from '#src/app/ui/widget-app/widget-app.ts';
import { McpAppsBridge } from '#src/shared/client/mcp-apps/mcp-apps-bridge.ts';
import { windowBridge } from '#src/shared/client/mcp-apps/mcp-apps-window-bridge.ts';
import { documentContainer } from '#tests/helpers/document-container.ts';
import { postedMethods } from '#tests/helpers/posted-methods.ts';
import { sendFromHost } from '#tests/helpers/sent-from-host.ts';

/**
 * The `ui/notifications/tool-result` the host sends for a tool whose result holds a draft.
 */
const DRAFT_RESULT = {
  jsonrpc: '2.0',
  method: 'ui/notifications/tool-result',
  params: {
    structuredContent: {
      id: 'draft-7',
    },
  },
};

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

  it.live('renders the id of the draft the host sends', () => {
    return Effect.gen(function* () {
      const container = yield* mountedWidget;

      yield* sendFromHost(DRAFT_RESULT);
      yield* settled(() => {
        return pipe(shownIn(container), String.includes('draft-7'));
      });

      assert.include(shownIn(container), 'draft-7');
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
