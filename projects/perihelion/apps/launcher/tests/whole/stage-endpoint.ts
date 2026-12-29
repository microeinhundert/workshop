import { STAGE_ENDPOINT, StageEndpoint } from '@microeinhundert/perihelion-remote-control';
import { Config, Layer } from 'effect';

/**
 * Where the test's Stage answers: on a port of its own (`WHOLE_STAGE_PORT`),
 * so a Stage that runs on this machine is never spoken to.
 */
export const stageEndpointLayer = Layer.effect(
  StageEndpoint,
  Config.map(Config.Port('WHOLE_STAGE_PORT'), (webSocketPort) => {
    return {
      ...STAGE_ENDPOINT,
      webSocketPort,
    };
  }),
);
