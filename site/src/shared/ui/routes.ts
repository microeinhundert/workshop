import { get, post, route } from 'remix/routes';

/**
 * The shared URL contract for page controllers, links and native forms.
 */
export const studioRoutes = route({
  boot: get('/assets/boot.js'),
  chunk: get('/assets/:name.js'),
  connect: post('/actions/connection'),
  connection: get('/connect'),
  deleteGeneration: post('/actions/generations/:draftId/:requestId/delete'),
  deleteGroup: post('/actions/groups/:draftId/:requestId/delete'),
  disconnect: post('/actions/disconnect'),
  generations: get('/generations'),
  group: get('/batches/:draftId/:requestId'),
  home: get('/'),
  pollGroup: post('/batches/:draftId/:requestId'),
  result: get('/results/:draftId/:requestId'),
  script: get('/assets/studio.js'),
});

/**
 * Where ChatGPT users install the Studio plugin.
 */
export const PLUGIN_URL = 'https://chatgpt.com/plugins/plugin_asdk_app_sites_b692168177b881918f6176d47a06e9e5';
