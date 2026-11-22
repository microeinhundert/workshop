import { get, post, route } from 'remix/routes';

/**
 * The shared URL contract of every path the Worker serves, grouped by the controller that owns it: browser scripts
 * and the stylesheet, the operator's schema migrations, the pages' data calls, result files, native form actions, pages, the platform endpoints and the operator's copy of the R2 records. Links, forms,
 * redirects, the RPC client and the router all build on it.
 */
export const studioRoutes = route({
  admin: {
    migrate: post('/admin/migrate'),
    migrations: get('/admin/migrations'),
  },
  assets: {
    boot: get('/assets/boot.js'),
    // Content-hashed shared chunks and the stylesheet, by file name; a wildcard, since variables stop at `.`.
    file: get('/assets/*file'),
    script: get('/assets/studio.js'),
  },
  data: {
    // The RPC client's HTTP protocol posts to its base URL with a trailing slash.
    rpc: post('/rpc(/)'),
  },
  files: {
    download: get('/download/:draftId/:requestId'),
    image: get('/image/:draftId/:requestId'),
  },
  forms: {
    connect: post('/actions/connection'),
    disconnect: post('/actions/disconnect'),
  },
  pages: {
    connection: get('/connect'),
    generations: get('/generations'),
    group: get('/groups/:draftId/:requestId'),
    home: get('/'),
    result: get('/results/:draftId/:requestId'),
  },
  platform: {
    mcp: '/mcp',
  },
  r2Copy: {
    copy: post('/admin/copy-r2'),
    deleteRecords: post('/admin/delete-r2-records'),
  },
});
