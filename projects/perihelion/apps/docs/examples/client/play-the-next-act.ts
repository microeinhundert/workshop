import { StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Skips to the start of the next Act.
 */
export const playTheNextAct = StageRemote.use((stageRemote) => {
  return stageRemote.nextAct;
});
