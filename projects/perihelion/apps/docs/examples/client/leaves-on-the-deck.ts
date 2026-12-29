import { BeamDegrees, Degrees, FixtureIndex, FocusDistance, Level, PanDegrees, RotatingGoboSlot, StageRemote, TiltDegrees } from '@microeinhundert/perihelion-remote-control';

/**
 * A head of the rear truss at full, throwing the leaves of rotating gobo 3, turned 30°, sharp on the deck.
 */
export const leavesOnTheDeck = StageRemote.use((stageRemote) => {
  return stageRemote.setFixtures({
    fixtures: [
      {
        group: 'rear-truss',
        index: FixtureIndex.make(40),
        parameters: {
          dimmer: Level.make(1),
          focusDistance: FocusDistance.make(17),
          pan: PanDegrees.make(0),
          rotatingGobo: RotatingGoboSlot.make(3),
          rotatingGoboAngle: Degrees.make(30),
          shutter: Level.make(1),
          tilt: TiltDegrees.make(15),
          zoom: BeamDegrees.make(14),
        },
      },
    ],
  });
});
