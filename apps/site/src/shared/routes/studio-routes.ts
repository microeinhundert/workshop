import { get, post } from '#src/shared/routes/route-pattern.ts';

/**
 * The shared URL contract of every path the Worker serves, grouped by the controller that owns it: browser scripts
 * and the stylesheet, the operator's schema migrations, the pages' data calls, result files and the reference images they were generated from, native form actions, pages and the platform endpoints. Links, forms,
 * redirects, the RPC client and the router all build on it.
 */
export const studioRoutes = {
  admin: {
    migrate: post('/admin/migrate'),
    migrations: get('/admin/migrations'),
  },
  assets: {
    // Content-hashed shared chunks and the stylesheet, by file name; a wildcard, since variables stop at `.`.
    file: get('/assets/*file'),
    hydrate: get('/assets/hydrate.js'),
  },
  data: {
    // The RPC client takes its URL from here and its HTTP protocol posts to it with a trailing slash.
    rpc: post('/rpc(/)'),
  },
  files: {
    download: get('/download/:draftId/:requestId'),
    image: get('/image/:draftId/:requestId'),
    referenceDownload: get('/download/:draftId/:requestId/references/:imageNumber'),
    referenceImage: get('/image/:draftId/:requestId/references/:imageNumber'),
  },
  forms: {
    connect: post('/actions/connection'),
    // A reload of the connection page the server answered a rejected key with, at the form's action.
    connectReload: get('/actions/connection'),
    disconnect: post('/actions/disconnect'),
  },
  pages: {
    connection: get('/connect'),
    group: get('/groups/:draftId/:requestId'),
    groups: get('/groups'),
    home: get('/'),
    library: get('/library'),
    result: get('/results/:draftId/:requestId'),
  },
  platform: {
    // The MCP server registers its own methods at this path.
    mcp: post('/mcp'),
  },
};
