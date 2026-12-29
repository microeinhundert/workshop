import { StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The moment of the Score the transport stands at, in seconds.
 */
export const readTheMoment = StageRemote.use((stageRemote) => {
  return stageRemote.readProperty('Seconds');
});
