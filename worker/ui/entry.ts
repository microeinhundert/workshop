import { run } from 'remix/component';
import { Gallery } from './gallery.tsx';
import { Group } from './group.tsx';
import { Connection } from './connection.tsx';
export { Gallery, Group, Connection };
const entries = { Gallery, Group, Connection };
const app = run({
  loadModule(moduleUrl, exportName) {
    const url = new URL(moduleUrl, location.origin);
    if (
      url.origin !== location.origin ||
      url.pathname !== '/assets/studio.js' ||
      !Object.hasOwn(entries, exportName)
    )
      throw new TypeError('Unknown Studio component');
    return entries[exportName as keyof typeof entries];
  },
});
app.addEventListener('error', () =>
  console.error('Studio could not update the page. Please reload to try again.'),
);

// Browser history restoration starts from saved server state after disposal.
window.addEventListener('pagehide', () => app.dispose());
window.addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload();
});
