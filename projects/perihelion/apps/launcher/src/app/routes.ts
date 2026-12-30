import { index, route, type RouteConfig } from '@react-router/dev/routes';

/**
 * The routes of the Launcher, by module path relative to `src/app/`: its one page, the live route the page follows,
 * the commands its buttons send, and where it tells of its own errors.
 */
const ROUTES: RouteConfig = [
  index('../pages/launcher-page/launcher-page.tsx'),
  route('changes', 'http/changes.ts'),
  route('install/retry', 'http/retry-install.ts'),
  route('launcher/move', 'http/move-launcher.ts'),
  route('launcher/restart', 'http/restart-launcher.ts'),
  route('stage/start', 'http/start-stage.ts'),
  route('stage/stop', 'http/stop-stage.ts'),
  route('show/transport', 'http/set-transport.ts'),
  route('show/flash-warning', 'http/answer-flash-warning.ts'),
  route('show/start', 'http/start-show.ts'),
  route('show/skip-opening', 'http/skip-opening.ts'),
  route('opening/choice', 'http/choose-opening.ts'),
  route('reports/choice', 'http/choose-reports.ts'),
  route('reports/page-fault', 'http/take-page-fault.ts'),
];

export default ROUTES;
