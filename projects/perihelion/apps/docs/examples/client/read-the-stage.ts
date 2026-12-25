import { StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The Stage's state as it stands now.
 */
export const readTheStage = StageRemote.use((stageRemote) => {
  return stageRemote.state;
});
