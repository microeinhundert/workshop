import { MusicId, ScoreId, StageRemote, TrackId } from '@microeinhundert/perihelion-remote-control';

/**
 * Has the Stage fetch a Track, its music and a Score, and play that Score once all three are ready.
 */
export const loadAScore = StageRemote.use((stageRemote) => {
  return stageRemote.loadTrack({
    music: MusicId.make('e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3'),
    score: ScoreId.make('c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3'),
    track: TrackId.make('9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c'),
  });
});
