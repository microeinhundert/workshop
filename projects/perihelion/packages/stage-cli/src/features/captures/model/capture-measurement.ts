import { Duration } from 'effect';

import { FRAMES_AFTER, settledFrame } from '#src/features/captures/model/capture-sequence.ts';

/**
 * How long the run goes on after the last of the frame times, so that the engine has written them.
 */
const WRITING_TIME = Duration.seconds(1);

/**
 * What a measurement's run is made from: the name of its capture, how many
 * seconds of frame times it takes and how many frames the image settles for before.
 */
interface MeasuredRun {
  readonly name: string;
  readonly seconds: number;
  readonly settleFrames: number;
}

/**
 * The file name of the CSV profile a capture's frame times are taken in.
 */
export const measuredProfile = (name: string) => {
  return `${name}.perf.csv`;
};

/**
 * The switches of a run that takes a settled frame and, once that is written, the seconds of frame times. The engine
 * keeps no more of these than their totals, so the run is profiled from its start: `Perihelion.Alternate` marks the
 * frame the times begin at in the profile, then closes it, which a run that merely quits does not, and quits.
 */
export const measurementSwitches = ({ name, seconds, settleFrames }: MeasuredRun): readonly string[] => {
  const measuredFrom = settledFrame(settleFrames) + FRAMES_AFTER;

  return [
    `-ExecCmds=csvprofile STARTFILE=${measuredProfile(name)},csvprofile start`,
    `-csvExecCmds=1:Agent.Capture ${name} ${settleFrames},${measuredFrom}:Perihelion.Alternate ${seconds + Duration.toSeconds(WRITING_TIME)} 1 Agent.PerfCapture ${seconds} ${name}`,
  ];
};
