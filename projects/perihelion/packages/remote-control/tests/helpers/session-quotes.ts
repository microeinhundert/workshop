import { unindent } from '@microeinhundert/effect-kit';
import { Effect, Schema } from 'effect';

import { type ColourPreset, PresetName } from '#src/shared/model/colour-preset.ts';
import { Level } from '#src/shared/model/desk-measures.ts';
import type { StoredDrawing } from '#src/shared/model/screen-drawing.ts';
import { ScreenLayer } from '#src/shared/model/screen-layer.ts';
import { FormCount, LayerName, ScreenPresetName } from '#src/shared/model/screen-measures.ts';
import type { ScreenPreset } from '#src/shared/model/screen-preset.ts';
import type { ScreenUseState } from '#src/shared/model/screen-use-state.ts';
import type { ShowState } from '#src/shared/model/show-state.ts';
import type { TrackState } from '#src/shared/model/track-state.ts';

/**
 * Reads a JSON text; a fixture that is no JSON is a broken test, so a defect.
 */
export const readJson = (text: string) => {
  return Schema.decodeEffect(Schema.fromJsonString(Schema.Json))(text).pipe(Effect.orDie);
};

/**
 * The requests and answers `docs/remote-control-sessions.md` quotes from a running stage
 * behind its guard, each verbatim, the answers as the stage sent them with their whitespace
 * taken out, so the client is checked against what the engine really took and answered.
 * Only `api` is written by hand, with the number of the version the client is built for.
 *
 * From "A session with the Opening" (Unreal 5.9.0, 28 December 2026) are `firstState`, which is `GetState` of a stage
 * nobody has programmed yet, `openingState`, that of one that plays the Opening, and `statePush`, the push a subscriber
 * received at once. That stage had no masks yet, which none of the three would show.
 *
 * From a session the document quotes no longer (a stage of version 14,
 * 31 December 2026) is `endState`, that of a Show that is over.
 *
 * The rest is from "A session with the screens, the spreads and the phasers" (a stage of version 10, 27 December 2026):
 * `programmedState`, the state of a stage with two layers on its panels, whose generators and effects have names of two
 * words, and the `…Refused` answers, what the guard said to a field past its range, a function of another class and a
 * read of another property. The two fields version 12 added to the state, `Phase` and `OpeningSecondsLeft`, are written
 * into it by hand, as the stage of `firstState` gives them. Its presets, which the document shortens, stand here whole.
 *
 * `LengthSeconds` and `Track`, which version 14 added, are written by hand into every
 * state, and so are the three fields of a Score that version 15 added to `Track`, and
 * `ShowSeconds`, `ShowLengthSeconds` and `Show`, which version 16 added, and
 * `bIsLookingOverScore` and `FlashesLeftOut`, which version 17 added.
 */
const SESSION_TEXT = unindent`
  {
    "api": {"ReturnValue":{"Version":17,"WebSocketMessages":["stage.subscribe","stage.unsubscribe","stage.setScreenDrawings"]}},
    "firstState": {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":5.1292066492140291,"LengthSeconds":90,"ShowSeconds":5.1292066492140291,"ShowLengthSeconds":90,"Show":{"Tracks":[],"TrackIndex":{},"NextIndex":{},"bIsNextReady":false,"JumpingToIndex":{},"bIsLoading":false,"Failure":""},"Track":{"Loaded":"","Music":"","Score":"","Fetching":"","FetchingScore":"","Failed":"","FailedScore":"","Failure":""},"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":10.942307518323263,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bIsLookingOverScore":false,"FlashesLeftOut":0,"bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":0.068478167057037354,"G":0.49102085828781128,"B":1}},{"Name":"Accent","Color":{"R":0.1441284716129303,"G":0.015996292233467102,"B":1}}],"ScreenPresets":[],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}},
    "fixtureIndexRefused": {"errorMessage":"Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.","field":"Command.Fixtures[1].Index"},
    "flashesLeftOut": {"ReturnValue":{"Score":"c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3","bIsLooking":false,"Flashes":[{"Clips":["panels-fast"],"TooSoonAfter":["truss-fast"],"Beats":[50.677]}]}},
    "functionRefused": {"errorMessage":"K2_DestroyActor on /Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage is not a function of the stage actor; only the stage actor's own functions are called."},
    "nextAct": {"Command": {}},
    "endState": {"ReturnValue":{"Phase":"Over","OpeningSecondsLeft":0,"Seconds":150,"LengthSeconds":150,"ShowSeconds":150,"ShowLengthSeconds":150,"Show":{"Tracks":[{"Track":"59670125be8595581c9853b29aa6db8958f400c75f49abebe9cba1299b45aa38","Music":"","Score":"","StartSeconds":0,"LengthSeconds":150,"PauseSeconds":0,"Failure":""}],"TrackIndex":{"TrackIndex":0},"NextIndex":{},"bIsNextReady":false,"JumpingToIndex":{},"bIsLoading":false,"Failure":""},"Track":{"Loaded":"59670125be8595581c9853b29aa6db8958f400c75f49abebe9cba1299b45aa38","Music":"","Score":"","Fetching":"","FetchingScore":"","Failed":"","FailedScore":"","Failure":""},"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":127.95151515151515,"Act":3,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bIsLookingOverScore":false,"FlashesLeftOut":0,"bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":0,"G":0,"B":0}},{"Name":"Accent","Color":{"R":0,"G":0,"B":0}}],"ScreenPresets":[],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}},
    "openingState": {"ReturnValue":{"Phase":"Opening","OpeningSecondsLeft":23.142313454300165,"Seconds":0,"LengthSeconds":90,"ShowSeconds":0,"ShowLengthSeconds":90,"Show":{"Tracks":[],"TrackIndex":{},"NextIndex":{},"bIsNextReady":false,"JumpingToIndex":{},"bIsLoading":false,"Failure":""},"Track":{"Loaded":"","Music":"","Score":"","Fetching":"","FetchingScore":"","Failed":"","FailedScore":"","Failure":""},"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":0,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bIsLookingOverScore":false,"FlashesLeftOut":0,"bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.45078578591346741,"B":0.063010014593601227}},{"Name":"Accent","Color":{"R":0.53947949409484863,"G":0.031896032392978668,"B":0.0030352699104696512}}],"ScreenPresets":[],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}},
    "programmedState": {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":9.4000000000000004,"LengthSeconds":90,"ShowSeconds":9.4000000000000004,"ShowLengthSeconds":90,"Show":{"Tracks":[],"TrackIndex":{},"NextIndex":{},"bIsNextReady":false,"JumpingToIndex":{},"bIsLoading":false,"Failure":""},"Track":{"Loaded":"","Music":"","Score":"","Fetching":"","FetchingScore":"","Failed":"","FailedScore":"","Failure":""},"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":20.053333333333335,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Programmer","ShowSource":"Playback","FixturesSource":"Programmer","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Programmer","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":6,"FlashForecast":"NoneHeldBack","bIsLookingOverScore":false,"FlashesLeftOut":0,"bAreFlashesSoftened":true,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":0.068478167057037354,"G":0.49102085828781128,"B":1}},{"Name":"Accent","Color":{"R":0.1441284716129303,"G":0.015996292233467102,"B":1}}],"ScreenPresets":[{"Name":"House rings","Layers":[{"Name":"Curtains","Generator":"Aurora","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],"Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},"Blend":{},"Level":{"Values":[0.40000000000000002],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},{"Name":"Rings","Generator":"Rings","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[6],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],"Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},"Blend":{"Blend":"Screen"},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}]}],"ScreenDrawings":[],"Screens":[{"Use":{"Surfaces":"All","Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Preset":"","Layers":[{"Name":"Grid","Generator":"FloorGrid","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[{"Kind":"ZoomPulse","Wet":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Amount":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Angle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Size":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Beats":{}},{"Kind":"HueShift","Wet":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Amount":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Angle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Size":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Beats":{}}],"Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],"Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},"Blend":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},{"Name":"Chase","Generator":"PanelChase","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],"Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},"Blend":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}],"Overrides":[],"Frame":"Canvas","Fit":"Fill","PhaseAcross":0,"bIsBackFlipped":true,"bIsResynced":false,"Crossing":{"Kind":"Cut","Beats":4,"Start":"Now"}},"Crossed":1}],"bAreScreensHeldBack":true,"HeadsWithoutImage":0}},
    "propertyRefused": {"errorMessage":"bHidden of /Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage is not the stage's state: only the stage actor's Seconds, View and ControlSource are read."},
    "readSeconds": {"Seconds":31.25},
    "releaseAll": {"Command": {}},
    "releaseAllAnswer": {"Command":{"Channels":[]}},
    "releaseFixtures": {"Command": {"Channels": ["Fixtures"]}},
    "setFixtures": {"Command": {"Fixtures": [{"Group": {"Group": "Rails"}, "Index": {"Index": 3}, "Parameters": {"Pan": {"Values": [30]}, "Tilt": {"Values": [45]}, "Dimmer": {"Values": [1]}}}]}},
    "setFlashes": {"Command": {"bAreSoftened": {"bAreSoftened": true}, "bIsWarningGiven": {"bIsWarningGiven": true}}},
    "setLasers": {"Command": {"Lasers": [{"Index": 1, "Parameters": {"Pattern": {"Pattern": "Circle"}, "Level": {"Values": [0.5]}}}]}},
    "setPixelLines": {"Command": {"Lines": [{"Line": {"Line": 3}, "From": {"From": 20}, "To": {"To": 40}, "Parameters": {"Level": {"Level": 0.2}, "Color": {"Color": {"R": 0, "G": 0.4, "B": 1}}}}]}},
    "setShow": {"Command": {"Clock": {"Act": {"Act": 4}}, "Palette": {"Primary": {"Primary": {"R": 1, "G": 0.1, "B": 0.05}}}}},
    "setStrobes": {"Command": {"Strobes": [{"Row": {"Row": 0}, "Parameters": {"Intensity": {"Intensity": 1}, "Mode": {"Mode": "Flash"}, "Rate": {"Rate": 2}, "FlashSeconds": {"FlashSeconds": 0.04}}}]}},
    "setTransport": {"Command": {"Seconds": {"Seconds": 16.25}, "bIsPlaying": false, "Rate": {"Rate": 1}}},
    "setTrusses": {"Command": {"Rails": [{"Index": 3, "Parameters": {"Height": {"Height": 12}, "Tilt": {"Tilt": 10}}}], "Flown": []}},
    "setTrussesAnswer": {"Command":{"Rails":[{"Index":3,"Parameters":{"Height":{"Height":12},"Tilt":{"Tilt":10},"Travel":{}}}],"Flown":[]}},
    "setView": {"Command": {"View": "Crane", "Yaw": 0, "Pitch": 0, "Zoom": 1.5}},
    "statePush": {"Type":"StageStateChanged","Extent":"Whole","State":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":31.25,"LengthSeconds":90,"ShowSeconds":31.25,"ShowLengthSeconds":90,"Show":{"bIsNextReady":false,"bIsLoading":false},"Track":{"Loaded":"","Music":"","Score":"","Fetching":"","FetchingScore":"","Failed":"","FailedScore":"","Failure":""},"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":66.666666666666671,"Act":2,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":11,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bIsLookingOverScore":false,"FlashesLeftOut":0,"bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.049706578254699707,"B":0.009721219539642334}},{"Name":"Accent","Color":{"R":0.45641103386878967,"G":0.0012141093611717224,"B":0.048171818256378174}}],"ScreenPresets":[{"Name":"House rings","Layers":[{"Name":"Curtains","Generator":"Aurora","Level":{"Values":[0.40000000000000002],"bIsStepped":false,"Phaser":{"Beats":4},"Swing":{"Beats":4}}},{"Name":"Rings","Generator":"Rings","Count":{"Values":[6],"Phaser":{"Beats":4}},"Blend":{"Blend":"Screen"}}]}],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
  }
`;

/**
 * The palette's two presets as the session's first state holds them, in the colours of the show's first act.
 */
export const FIRST_PALETTE: readonly ColourPreset[] = [
  {
    color: {
      blue: Level.make(1),
      green: Level.make(0.4910208582878113),
      red: Level.make(0.06847816705703735),
    },
    name: PresetName.make('Key'),
  },
  {
    color: {
      blue: Level.make(1),
      green: Level.make(0.015996292233467102),
      red: Level.make(0.1441284716129303),
    },
    name: PresetName.make('Accent'),
  },
];

/**
 * The palette's two presets as the session's push holds them, in the colours of the show's third act.
 */
export const PUSHED_PALETTE: readonly ColourPreset[] = [
  {
    color: {
      blue: Level.make(0.009721219539642334),
      green: Level.make(0.04970657825469971),
      red: Level.make(1),
    },
    name: PresetName.make('Key'),
  },
  {
    color: {
      blue: Level.make(0.048171818256378174),
      green: Level.make(0.0012141093611717224),
      red: Level.make(0.4564110338687897),
    },
    name: PresetName.make('Accent'),
  },
];

/**
 * The screen presets of the session's first state: none is stored.
 */
export const FIRST_SCREEN_PRESETS: readonly ScreenPreset[] = [];

/**
 * The screen preset the session's push holds.
 */
export const PUSHED_SCREEN_PRESETS: readonly ScreenPreset[] = [
  {
    layers: [
      ScreenLayer.make({
        generator: 'aurora',
        level: Level.make(0.4),
        name: LayerName.make('Curtains'),
      }),
      ScreenLayer.make({
        blend: 'screen',
        count: FormCount.make(6),
        generator: 'rings',
        name: LayerName.make('Rings'),
      }),
    ],
    name: ScreenPresetName.make('House rings'),
  },
];

/**
 * The drawings of the session's states: none is stored.
 */
export const SESSION_DRAWINGS: readonly StoredDrawing[] = [];

/**
 * What the session's state and its push hold on the LED panels: nothing is programmed there.
 */
export const SESSION_SCREENS: readonly ScreenUseState[] = [];

/**
 * The Show of the session's states: the built-in one, to no Track.
 */
export const SESSION_SHOW: ShowState = {
  isLoading: false,
  isNextReady: false,
};

/**
 * The Track of the session's states: none was ever asked for.
 */
export const SESSION_TRACK: TrackState = {};

/**
 * An answer whose return value is an object.
 */
const Answer = Schema.Struct({
  ReturnValue: Schema.JsonObject,
});

/**
 * The quotes by their names: the parameters of each call (`setFixtures`,
 * …) and the answers (`…Answer`, the refusals, the state and its push).
 */
const SessionQuotes = Schema.Struct({
  api: Answer,
  endState: Answer,
  firstState: Answer,
  fixtureIndexRefused: Schema.Json,
  flashesLeftOut: Schema.Json,
  functionRefused: Schema.Json,
  nextAct: Schema.Json,
  openingState: Answer,
  programmedState: Answer,
  propertyRefused: Schema.Json,
  readSeconds: Schema.Json,
  releaseAll: Schema.Json,
  releaseAllAnswer: Schema.Json,
  releaseFixtures: Schema.Json,
  setFixtures: Schema.Json,
  setFlashes: Schema.Json,
  setLasers: Schema.Json,
  setPixelLines: Schema.Json,
  setShow: Schema.Json,
  setStrobes: Schema.Json,
  setTransport: Schema.Json,
  setTrusses: Schema.Json,
  setTrussesAnswer: Schema.Json,
  setView: Schema.Json,
  statePush: Schema.Struct({
    Extent: Schema.Json,
    State: Schema.JsonObject,
    Type: Schema.Json,
  }),
});

/**
 * The session's quotes; a quote that is no JSON is a broken fixture, so a defect.
 */
export const sessionQuotes = Schema.decodeEffect(Schema.fromJsonString(SessionQuotes))(SESSION_TEXT).pipe(Effect.orDie);

/**
 * The body of a call of a function of the stage actor, as the document quotes
 * it: the object path, the function, its parameters and no transaction.
 */
export const stageCallOf = (functionName: string, parameters: Schema.Json) => {
  return {
    functionName,
    generateTransaction: false,
    objectPath: '/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage',
    parameters,
  };
};
