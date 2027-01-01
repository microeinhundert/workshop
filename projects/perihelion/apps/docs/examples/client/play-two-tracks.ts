import { MusicId, ScoreId, ShowSeconds, StageRemote, TrackId } from '@microeinhundert/perihelion-remote-control';

/**
 * Has the Stage play the Show to two Tracks: one with its own Score, four seconds of dark, and one after it.
 */
export const playTwoTracks = StageRemote.use((stageRemote) => {
  return stageRemote.loadShow({
    tracks: [
      {
        music: MusicId.make('e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3'),
        pauseSeconds: ShowSeconds.make(4),
        score: ScoreId.make('c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3'),
        track: TrackId.make('9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c'),
      },
      {
        track: TrackId.make('4905d1905ed1b52cf39299885f12999add5cdcd1898d19a50d5be67b1317d930'),
      },
    ],
  });
});
