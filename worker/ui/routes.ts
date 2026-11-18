import { get, post, route } from 'remix/routes';
/** The shared URL contract for page controllers, links and native forms. */
export const studioRoutes = route({
  home: get('/'),
  generations: get('/generations'),
  connection: get('/connect'),
  result: get('/results/:draftId/:requestId'),
  group: get('/batches/:draftId/:requestId'),
  pollGroup: post('/batches/:draftId/:requestId'),
  connect: post('/actions/connection'),
  disconnect: post('/actions/disconnect'),
  deleteGeneration: post('/actions/generations/:draftId/:requestId/delete'),
  deleteGroup: post('/actions/groups/:draftId/:requestId/delete'),
  script: get('/assets/studio.js'),
  boot: get('/assets/boot.js'),
  chunk: get('/assets/:name.js'),
});
export const pluginUrl =
  'https://chatgpt.com/plugins/plugin_asdk_app_sites_b692168177b881918f6176d47a06e9e5';
