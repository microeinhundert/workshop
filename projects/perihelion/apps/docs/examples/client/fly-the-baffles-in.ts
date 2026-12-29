import { StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Lowers the three baffles over the Rig.
 */
export const flyTheBafflesIn = StageRemote.use((stageRemote) => {
  return stageRemote.setShow({
    areBafflesFlownIn: true,
  });
});
