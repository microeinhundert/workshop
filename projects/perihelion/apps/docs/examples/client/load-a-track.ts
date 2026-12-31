import { StageRemote, TrackId } from '@microeinhundert/perihelion-remote-control';

/**
 * Has the Stage fetch a Track and play the Show to it once it is ready.
 */
export const loadATrack = StageRemote.use((stageRemote) => {
  return stageRemote.loadTrack({
    track: TrackId.make('59670125be8595581c9853b29aa6db8958f400c75f49abebe9cba1299b45aa38'),
  });
});
