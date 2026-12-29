import { Degrees, PitchDegrees, StageRemote, ViewZoom } from '@microeinhundert/perihelion-remote-control';

/**
 * The crane at the back of the hall, zoomed in by half.
 */
export const watchFromTheCrane = StageRemote.use((stageRemote) => {
  return stageRemote.setView({
    pitch: PitchDegrees.make(0),
    view: 'crane',
    yaw: Degrees.make(0),
    zoom: ViewZoom.make(1.5),
  });
});
