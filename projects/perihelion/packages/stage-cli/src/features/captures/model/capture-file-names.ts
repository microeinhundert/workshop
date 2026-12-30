import { String } from 'effect';

/**
 * The file name of a capture's frame, in the captures folder.
 */
export const frameFile = (name: string) => {
  return `${name}.png`;
};

/**
 * The file name of the record of a capture's frame, in the captures folder.
 */
export const recordFile = (name: string) => {
  return `${name}.json`;
};

/**
 * The file name of the record of a capture's frame times, in the captures folder.
 */
export const measurementFile = (name: string) => {
  return `${name}.perf.json`;
};

/**
 * The file name of the CSV profile a capture's frame times are taken in, in the profiles folder.
 */
export const measuredProfile = (name: string) => {
  return `${name}.perf.csv`;
};

/**
 * The folder of a capture's sequence, in the captures folder.
 */
export const sequenceFolder = (name: string) => {
  return `${name}.frames`;
};

/**
 * The ending {@link sequenceFolder} gives a folder.
 */
const SEQUENCE_ENDING = /\.frames$/u;

/**
 * The path of a sequence's folder without its ending, which leaves the
 * capture's name; any other folder's path stays as it is.
 */
export const withoutSequenceEnding = String.replace(SEQUENCE_ENDING, '');
