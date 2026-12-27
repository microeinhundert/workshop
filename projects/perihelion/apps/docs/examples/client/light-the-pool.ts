import { DrawingName, ElementId, LayerName, Level, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The lamp with its beam dimmed and its pool in orange.
 */
export const lightThePool = StageRemote.use((stageRemote) => {
  return stageRemote.setScreens({
    uses: [
      {
        layers: [
          {
            drawing: DrawingName.make('Lamp'),
            elements: [
              {
                id: ElementId.make('beam'),
                level: Level.make(0.3),
              },
              {
                color: {
                  blue: Level.make(0),
                  green: Level.make(0.4),
                  red: Level.make(1),
                },
                id: ElementId.make('pool'),
              },
            ],
            generator: 'drawing',
            name: LayerName.make('Logo'),
          },
        ],
        surfaces: 'wall',
      },
    ],
  });
});
