import { get, post, route } from 'remix/routes';

/**
 * The shared URL contract of every path the Worker serves, grouped by the controller that owns it: browser scripts
 * and the stylesheet, the pages' data calls, result files, native form actions, pages and the platform endpoints. Links, forms,
 * redirects, the RPC client and the router all build on it.
 */
export const studioRoutes = route({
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
    download: get('/download/:draft_id/:request_id'),
    image: get('/image/:draft_id/:request_id'),
  },
  forms: {
    connect: post('/actions/connection'),
    disconnect: post('/actions/disconnect'),
  },
  pages: {
    connection: get('/connect'),
    generations: get('/generations'),
    group: get('/batches/:draft_id/:request_id'),
    home: get('/'),
    result: get('/results/:draft_id/:request_id'),
  },
  platform: {
    mcp: '/mcp',
  },
});
