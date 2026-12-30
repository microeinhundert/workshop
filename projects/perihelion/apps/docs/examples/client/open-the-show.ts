import { ArtistName, StageRemote } from '@microeinhundert/perihelion-remote-control';

/**
 * The Show from its beginning, the Opening with an artist's name before it.
 */
export const openTheShow = StageRemote.use((stageRemote) => {
  return stageRemote.startShow({
    artist: ArtistName.make('Nova Kestrel'),
    hasOpening: true,
  });
});
