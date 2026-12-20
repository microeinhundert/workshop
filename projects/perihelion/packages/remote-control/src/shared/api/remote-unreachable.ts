import { RemoteControlUnreachable } from '#src/shared/model/remote-control-failures.ts';

/**
 * The failure of a request to Remote Control at the host and port, for the reason given, with the command that starts
 * the stage.
 */
export const unreachableAt = (host: string, port: number) => {
  return (reason: string) => {
    return RemoteControlUnreachable.make({
      message: `Remote Control at ${host}:${port} ${reason}. Is the stage running (npm run unreal:game)?`,
    });
  };
};
