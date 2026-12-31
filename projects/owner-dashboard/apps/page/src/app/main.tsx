import { DateTime, Effect, Layer, Stream } from 'effect';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { moments } from '#src/app/lib/moments.ts';
import { DashboardPage } from '#src/app/ui/dashboard-page.tsx';
import { type ClaudeDatabase, layerClaude } from '#src/shared/api/claude-document-store.ts';
import { DocumentStore } from '#src/shared/model/document-store.ts';

import '#src/app/app.css';

/**
 * What the frame of an artifact gives its page. The answer is `null` where the page has no database.
 */
declare const claude: {
  readonly use: (capability: 'db') => Promise<ClaudeDatabase | null>;
};

/**
 * Brings the page to life.
 */
const program = Effect.gen(function* () {
  const documentStore = yield* DocumentStore;
  const now = yield* DateTime.nowInCurrentZone;
  const zone = yield* DateTime.CurrentTimeZone;
  const root = yield* Effect.fromNullishOr(document.querySelector('#page'));

  createRoot(root).render(
    <StrictMode>
      <DashboardPage documentStore={documentStore} moments={Stream.provideService(moments, DateTime.CurrentTimeZone, zone)} now={now} />
    </StrictMode>,
  );

  // The page uses the store for as long as it is open.
  return yield* Effect.never;
});

/**
 * What the page takes from the browser and from the frame around it.
 */
const layerPage = Layer.merge(
  DateTime.layerCurrentZoneLocal,
  layerClaude(() => {
    return claude.use('db');
  }),
);

await Effect.runPromise(Effect.provide(program, layerPage));
