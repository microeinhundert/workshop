import { DateTime, Effect, Stream } from 'effect';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { followedDashboard } from '#src/app/lib/followed-dashboard.ts';
import { DashboardPage } from '#src/app/ui/dashboard-page.tsx';
import { type ClaudeDatabase, layerClaude } from '#src/shared/api/claude-document-store.ts';

import '#src/app/app.css';

/**
 * What the frame of an artifact gives its page. The answer is `null` where the page has no database.
 */
declare const claude: {
  readonly use: (capability: 'db') => Promise<ClaudeDatabase | null>;
};

/**
 * The dashboard as the database of the artifact has it.
 */
const changes = Stream.provide(
  followedDashboard,
  layerClaude(() => {
    return claude.use('db');
  }),
);

/**
 * Brings the page to life.
 */
const program = Effect.gen(function* () {
  const now = yield* DateTime.nowInCurrentZone;
  const root = yield* Effect.fromNullishOr(document.querySelector('#page'));

  createRoot(root).render(
    <StrictMode>
      <DashboardPage changes={changes} now={now} />
    </StrictMode>,
  );
});

await Effect.runPromise(Effect.provide(program, DateTime.layerCurrentZoneLocal));
