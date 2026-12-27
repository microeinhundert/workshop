import { index, route, type RouteConfig } from '@react-router/dev/routes';

/**
 * The routes of the Launcher, by module path relative to `src/app/`: its one page, the live route the page follows and
 * the commands its buttons send.
 */
const ROUTES: RouteConfig = [
  index('../pages/launcher-page/launcher-page.tsx'),
  route('changes', 'http/changes.ts'),
  route('install/retry', 'http/retry-install.ts'),
  route('stage/start', 'http/start-stage.ts'),
  route('stage/stop', 'http/stop-stage.ts'),
  route('show/transport', 'http/set-transport.ts'),
  route('show/flash-warning', 'http/answer-flash-warning.ts'),
];

export default ROUTES;
