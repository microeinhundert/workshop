/**
 * How the game of a person starts.
 */
export interface GameStart {
  /**
   * Whether the sound is rendered and not played.
   */
  readonly isSilent: boolean;
  /**
   * Whether its viewer has been warned of the flashes already, so that the show starts without the flash warning.
   */
  readonly isWarned: boolean;
  /**
   * Whether the stage writes each picture to the log, for `sync pictures`.
   */
  readonly logsPictures: boolean;
}

/**
 * The switches a game is started with for what was chosen, none for what was not.
 */
export const gameSwitches = ({ isSilent, isWarned, logsPictures }: GameStart): readonly string[] => {
  const warned = isWarned ? ['-PerihelionWarned'] : [];
  const silent = isSilent ? ['-NonRealtimeAudio'] : [];
  const logged = logsPictures ? ['-LogCmds=LogPerihelionPictures Verbose'] : [];

  return [...warned, ...silent, ...logged];
};
