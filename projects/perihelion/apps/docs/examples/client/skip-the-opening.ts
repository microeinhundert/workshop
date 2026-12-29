import { StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Ends the Opening that plays: the Show's first beat comes within a second.
 */
export const skipTheOpening = StageRemote.use((stageRemote) => {
  return stageRemote.skipOpening;
});
