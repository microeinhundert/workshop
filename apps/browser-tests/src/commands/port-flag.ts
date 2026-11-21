import { Flag } from 'effect/cli';

/**
 * Port the Site's dev server listens on unless the caller picks another.
 */
const DEFAULT_PORT = 5173;

/**
 * `--port`: the port of the Site's dev server.
 */
export const portFlag = Flag.Int('port').pipe(Flag.withDescription("Port of the Site's dev server"), Flag.withDefault(DEFAULT_PORT));
