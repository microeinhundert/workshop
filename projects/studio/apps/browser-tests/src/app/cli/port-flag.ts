import { Flag } from 'effect/cli';

/**
 * Port `serve` listens on unless the caller picks another: the Vite default, which the README names.
 */
const SERVE_PORT = 5173;

/**
 * `--port` of the commands that run Sites for a while: the port of the Site's dev server; without it, each Site takes a
 * free port, so runs beside each other never meet on one.
 */
export const portFlag = Flag.Int('port').pipe(Flag.withDescription("Port of the Site's dev server (default: a free port for each Site)"), Flag.optional);

/**
 * `--port` of `serve`: the port of the Site's dev server.
 */
export const servePortFlag = Flag.Int('port').pipe(Flag.withDescription("Port of the Site's dev server"), Flag.withDefault(SERVE_PORT));
