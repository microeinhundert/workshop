import { LaserBank, LaserBeamCount, type LaserEntry, LaserIndex, Level, type LightColour, ScanOffset, ScanSize, StageRemote } from '@microeinhundert/perihelion-remote-control';
import { Array } from 'effect';

/**
 * Red, as the laser draws it.
 */
const RED: LightColour = {
  blue: Level.make(0),
  green: Level.make(0),
  red: Level.make(1),
};

/**
 * Green, as the laser draws it.
 */
const GREEN: LightColour = {
  blue: Level.make(0),
  green: Level.make(1),
  red: Level.make(0),
};

/**
 * A fan of five beams from one projector, 30° wide and 8° below its axis.
 */
const fan = (projector: number, color: LightColour): LaserEntry => {
  return {
    index: LaserIndex.make(projector),
    parameters: {
      beams: LaserBeamCount.make(5),
      color,
      level: Level.make(1),
      pattern: 'line',
      tilt: ScanOffset.make(-8),
      width: ScanSize.make(30),
    },
  };
};

/**
 * Every bank of lasers, turned off.
 */
const allOff = Array.map(LaserBank.literals, (bank): LaserEntry => {
  return {
    bank,
    parameters: {
      level: Level.make(0),
    },
  };
});

/**
 * A red fan from projector 0 and a green one from projector 1, with every other laser off.
 */
export const laserFan = StageRemote.use((stageRemote) => {
  return stageRemote.setLasers({
    lasers: [...allOff, fan(0, RED), fan(1, GREEN)],
  });
});
