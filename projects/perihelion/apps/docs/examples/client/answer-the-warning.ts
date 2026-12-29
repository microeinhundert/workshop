import { StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * Takes the Stage's flash warning down once your own page has warned the viewer, with the flashes softened to glows.
 */
export const answerTheWarning = StageRemote.use((stageRemote) => {
  return stageRemote.setFlashes({
    areSoftened: true,
    isWarningGiven: true,
  });
});
