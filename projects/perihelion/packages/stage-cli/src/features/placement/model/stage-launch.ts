import type { StageView } from '@microeinhundert/perihelion-remote-control/stage-terms';

/**
 * The View the stage launches at where the command line names none (`FPerihelionViewCommand::View`).
 */
export const LAUNCH_VIEW: StageView = 'floor';

/**
 * The second of the Show the stage launches at, and plays on from,
 * where the command line names none (`FPerihelionTransport::LaunchSeconds`).
 */
export const LAUNCH_SECOND = 2.8;
