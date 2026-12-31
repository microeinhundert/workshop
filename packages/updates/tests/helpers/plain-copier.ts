import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { ChildProcess } from 'effect/process';

/**
 * Copies an app with a program every machine has, for a test that runs on Linux too.
 */
export const plainCopier = (app: string, copy: string) => {
  return ChildProcess.make('/bin/cp', ['-R', app, copy], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });
};
