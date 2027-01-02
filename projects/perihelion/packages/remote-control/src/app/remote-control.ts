// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

export { httpRemoteControlLayer } from '#src/shared/api/http-remote-control.ts';

export { StageRemote } from '#src/shared/api/stage-remote.ts';

export { stateChanges } from '#src/shared/api/stage-state-changes.ts';

export { webSocketRemoteControlLayer } from '#src/shared/api/web-socket-remote-control.ts';

export { type Swing } from '#src/shared/model/channel-measures.ts';

export { ChannelColour } from '#src/shared/model/channel-value.ts';

export { ColourPreset, ColourPresetRemoval, ColourPresetsCommand, isPaletteName, PresetName } from '#src/shared/model/colour-preset.ts';

export { ContentHash } from '#src/shared/model/content-hash.ts';

export { Degrees, Level } from '#src/shared/model/desk-measures.ts';

export { DESK_NAME_FORM, DeskName } from '#src/shared/model/desk-name.ts';

export { FIXTURE_GROUP_SIZES, FixtureGroup } from '#src/shared/model/fixture-groups.ts';

export { FixtureParameters, FRAMING_BLADE_COUNT, FramingBlade, Prism, ShutterMode } from '#src/shared/model/fixture-parameters.ts';

export { FIXTURE_COUNT, FixtureEntry, FixtureId, FixtureIndex, FixturesCommand } from '#src/shared/model/fixtures-command.ts';

export { FlashForecast } from '#src/shared/model/flash-forecast.ts';

export { FlashesCommand } from '#src/shared/model/flashes-command.ts';

export { FlashesLeftOut, FlashesOfClips } from '#src/shared/model/flashes-left-out.ts';

export {
  AnimationRotationSpeed,
  BeamDegrees,
  BladeAngle,
  ColourWheelSlot,
  FocusDistance,
  FramingRotation,
  GoboRotationSpeed,
  GoboWheelSpeed,
  PanDegrees,
  PrismRotationSpeed,
  RotatingGoboSlot,
  StaticGoboSlot,
  StrobeRate,
  TiltDegrees,
} from '#src/shared/model/head-measures.ts';

export { LaserBeamCount, ScanOffset, ScanSize } from '#src/shared/model/laser-measures.ts';

export { GAP_COLUMN_COUNT, GapColumn, LASER_COUNT, LaserBank, LaserEntry, LaserIndex, LaserParameters, LaserPattern, LasersCommand, LaserSelection } from '#src/shared/model/lasers-command.ts';

export { LightColour } from '#src/shared/model/light-colour.ts';

export { atLeast, between, upToComposedLength } from '#src/shared/model/measure-range.ts';

export { PassBeats, StepWidth } from '#src/shared/model/phaser.ts';

export { LineMetres, PatternMetres, PIXEL_LINE_COUNT, PIXEL_LINE_METRES, PixelLineEntry, PixelLineIndex, PixelLineParameters, PixelLinesCommand, PixelLineSource, RunnerSpacing, RunnerSpeed } from '#src/shared/model/pixel-lines-command.ts';

export { ControlSource, ProgrammerChannel, ReleaseCommand } from '#src/shared/model/programmer-channel.ts';

export { RemoteAnswerUnreadable, RemoteCallRefused, RemoteCommandInvalid, RemoteCommandRefused, RemoteControlUnreachable, StageVersionUnsupported } from '#src/shared/model/remote-control-failures.ts';

export { RemoteControlPushes, type RemoteControlPushesPort } from '#src/shared/model/remote-control-pushes.ts';

export { RemoteControl, type RemoteControlPort, type RemoteRequest, type RemoteResponse } from '#src/shared/model/remote-control.ts';

export { REMOTE_ANSWER_DEADLINE, type RemoteEndpoint, STAGE_ENDPOINT, StageEndpoint } from '#src/shared/model/remote-endpoint.ts';

export { repeatedNameRefusal } from '#src/shared/model/repeated-name.ts';

export { CrossingBeats, ScreenCrossing } from '#src/shared/model/screen-crossing.ts';

export { ScreenDrawingElement } from '#src/shared/model/screen-drawing-element.ts';

export { ScreenDrawing, ScreenDrawingRemoval, ScreenDrawingsCommand, StoredDrawing } from '#src/shared/model/screen-drawing.ts';

export { BlockSize, EchoCount, EffectDegrees, EffectReach, GlitchAmount, LightSteps, PulseAmount, SliceSize, TwirlDegrees, WarpAmount } from '#src/shared/model/screen-effect-measures.ts';

export { ScreenEffect } from '#src/shared/model/screen-effect.ts';

export { SCREEN_GENERATOR_DEFAULTS, type ScreenGeneratorDefaults } from '#src/shared/model/screen-generator-defaults.ts';

export { ScreenLayer, ScreenOverride } from '#src/shared/model/screen-layer.ts';

export { MOST_DRAWINGS, MOST_EFFECTS, MOST_ELEMENTS, MOST_LAYERS, MOST_OVERRIDES, MOST_PALETTE_COLOURS, MOST_PICTURES, MOST_STORED_DRAWINGS, MOST_SVG_CHARACTERS, PANEL_COUNT } from '#src/shared/model/screen-lists.ts';

export {
  CycleBeats,
  CycleDegrees,
  DrawingName,
  ElementId,
  FormCount,
  LayerName,
  LightPower,
  NoiseBend,
  NoiseOctaves,
  OutlineWidth,
  PictureScale,
  PictureStretch,
  PictureTurn,
  PictureUnits,
  RepeatCount,
  RevealDegrees,
  ScreenPresetName,
  SegmentCount,
  SvgText,
  VariationSeed,
} from '#src/shared/model/screen-measures.ts';

export { ScreenPreset, ScreenPresetRemoval, ScreenPresetsCommand } from '#src/shared/model/screen-preset.ts';

export { ScreenUseState } from '#src/shared/model/screen-use-state.ts';

export { DrawingOrder, DrawingPaint, DrawingReveal, ScreenBlend, ScreenCrossingKind, ScreenCrossingStart, ScreenCurve, ScreenDirection, ScreenFit, ScreenFrame, ScreenGenerator, ScreenSurfaces } from '#src/shared/model/screen-words.ts';

export { PanelSelection, ScreensCommand, ScreenUse } from '#src/shared/model/screens-command.ts';

export { Selection, SelectionCount, SelectionGroups, SelectionOffset, SelectionOrder } from '#src/shared/model/selection.ts';

export { BEATS_PER_BAR, FASTEST_TEMPO, LONGEST_SCORE, LONGEST_SHOW, MOST_ACTS, MOST_BEATS, MOST_TRACKS } from '#src/shared/model/show-limits.ts';

export { ShowLoad, ShowTrack } from '#src/shared/model/show-load.ts';

export { ActIndex, BarIndex, Beat, ClockTempo, CueBeat, PhraseBeat, PhraseIndex, Rate, ScoreSeconds, Seconds, SHOW_LENGTH, ShowSeconds, Tempo, TrackIndex, TransportSeconds } from '#src/shared/model/show-measures.ts';

export { AnswerCue, ConfettiPieces, CueFocus, CueState, EffectCue, EffectsState, JetMask, LaserCue, ScreenLook, ScreenMotif, ScreenState, ShowClock, ShowPalette, ShowParameters } from '#src/shared/model/show-parameters.ts';

export { AnnouncementId, ArtistName, LONGEST_ARTIST_NAME, OPENING_LENGTH, OpeningSeconds, ShowPhase, ShowStart } from '#src/shared/model/show-start.ts';

export { ShowState, ShowTrackState } from '#src/shared/model/show-state.ts';

export { picturesRefusal } from '#src/shared/model/stack-pictures.ts';

export { StageAnswer } from '#src/shared/model/stage-answer.ts';

export { STAGE_API_VERSION, StageApi } from '#src/shared/model/stage-api.ts';

export { PresetColour, StageColour } from '#src/shared/model/stage-colour.ts';

export { STAGE_ACTOR_NAME, STAGE_OBJECT_PATH, StageProperty } from '#src/shared/model/stage-object.ts';

export { FlashCount, HeadCount, StageState } from '#src/shared/model/stage-state.ts';

export { StageTransport } from '#src/shared/model/stage-transport.ts';

export { StageView } from '#src/shared/model/stage-view.ts';

export { MOST_PRESETS } from '#src/shared/model/stored-presets.ts';

export {
  ChaseSpread,
  FlashRate,
  FlashSeconds,
  SparkleDensity,
  STROBE_COLUMN_COUNT,
  STROBE_COUNT,
  STROBE_ROW_COUNT,
  StrobeColumn,
  StrobeEntry,
  StrobeIndex,
  StrobeMode,
  StrobeParameters,
  StrobeRow,
  StrobesCommand,
  StrobeSegments,
  TailSeconds,
} from '#src/shared/model/strobes-command.ts';

export { MusicId, ScoreId, TrackId } from '#src/shared/model/track-ids.ts';

export { TrackLoad } from '#src/shared/model/track-load.ts';

export { TrackState } from '#src/shared/model/track-state.ts';

export { FLOWN_BATTEN_COUNT, FlownEntry, FlownIndex, FlownParameters, RAIL_COUNT, RailEntry, RailIndex, RailParameters, TrussesCommand, TrussHeight, TrussTiltDegrees } from '#src/shared/model/trusses-command.ts';

export { PitchDegrees, ViewCommand, ViewZoom } from '#src/shared/model/view-command.ts';
