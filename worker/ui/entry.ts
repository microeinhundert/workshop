import { run } from 'remix/component';
import { createStudioModuleLoader } from './module-loader.ts';
const app = run({
  loadModule: createStudioModuleLoader(location.origin, (url) => import(url)),
});
app.addEventListener('error', () =>
  console.error('Studio could not update the page. Please reload to try again.'),
);
window.addEventListener('pagehide', () => app.dispose());
window.addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload();
});
