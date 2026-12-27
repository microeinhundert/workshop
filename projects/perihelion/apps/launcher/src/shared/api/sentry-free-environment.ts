import { Record, String } from 'effect';

/**
 * How the names of the variables begin that tell a program where and how to report to Sentry.
 */
const SENTRY_VARIABLE = 'SENTRY_';

/**
 * The Launcher's own environment for a program it starts, without what says where that program reports to: only the
 * Launcher itself decides that, whatever the person's shell was set up for.
 */
export const sentryFreeEnvironment = () => {
  return Record.filter(globalThis.process.env, (_value, name) => {
    return !String.startsWith(name, SENTRY_VARIABLE);
  });
};
