import config from './vite.config.ts';

/**
 * The format configuration of `vite.config.ts`, for a bare `oxfmt` run: `vp fmt` reads the `fmt` field there, oxfmt
 * itself only reads a file of its own, and without one it formats with its defaults.
 */
export default config.fmt;
