import { get, post, route } from 'remix/routes';

/**
 * The shared URL contract of every path the Worker serves, grouped by the controller that owns it: browser scripts,
 * the pages' data calls, result files, native form actions, pages and the platform endpoints. Links, forms,
 * redirects, the RPC client and the router all build on it.
 */
export const studioRoutes = route({
  assets: {
    boot: get('/assets/boot.js'),
    chunk: get('/assets/:name.js'),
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
    deleteGeneration: post('/actions/generations/:draftId/:requestId/delete'),
    deleteGroup: post('/actions/groups/:draftId/:requestId/delete'),
    disconnect: post('/actions/disconnect'),
    pollGroup: post('/batches/:draftId/:requestId'),
  },
  pages: {
    connection: get('/connect'),
    generations: get('/generations'),
    group: get('/batches/:draftId/:requestId'),
    home: get('/'),
    result: get('/results/:draftId/:requestId'),
  },
  platform: {
    api: post('/api/*path'),
    mcp: '/mcp',
  },
});

/**
 * Source id of the browser module that exports every hydrated component; the renderer resolves it to the
 * deployed, versioned Studio script.
 */
export const STUDIO_CLIENT_SOURCE = 'file:src/app/ui/client-components.ts';

/**
 * The client entry id of a hydrated component exported by the Studio client module.
 */
export const studioClientEntry = (exportName: string) => {
  return `${STUDIO_CLIENT_SOURCE}#${exportName}`;
};

/**
 * Where ChatGPT users install the Studio plugin.
 */
export const PLUGIN_URL = 'https://chatgpt.com/plugins/plugin_asdk_app_sites_b692168177b881918f6176d47a06e9e5';
