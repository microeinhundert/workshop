import { StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The version of the stage's API and the WebSocket messages it sends.
 */
export const readTheApi = StageRemote.use((stageRemote) => {
  return stageRemote.api;
});
