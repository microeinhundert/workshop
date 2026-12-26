import { DrawingName, StageRemote, SvgText } from '@microeinhundert/perihelion-remote-control';

/**
 * A lamp: its beam, which is two lines, and the pool of light below it.
 */
const LAMP =
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2' stroke-linecap='round'><g id='beam'><path d='M12 2.75 4.75 18.25'/><path d='M12 2.75 19.25 18.25'/></g><ellipse id='pool' cx='12' cy='18.25' rx='7.25' ry='2.75'/></svg>";

/**
 * The lamp under the name `Lamp`.
 */
export const storeADrawing = StageRemote.use((stageRemote) => {
  return stageRemote.setScreenDrawings({
    drawings: [
      {
        name: DrawingName.make('Lamp'),
        svg: SvgText.make(LAMP),
      },
    ],
  });
});
