import { StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The flashes softened to glows, for this session and the next ones.
 */
export const softenTheFlashes = StageRemote.use((stageRemote) => {
  return stageRemote.setFlashes({
    areSoftened: true,
  });
});
