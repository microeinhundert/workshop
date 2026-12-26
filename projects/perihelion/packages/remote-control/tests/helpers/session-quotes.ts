import { unindent } from '@microeinhundert/effect-kit';
import { Effect, Schema } from 'effect';

import { type ColourPreset, PresetName } from '#src/shared/model/colour-preset.ts';
import { Level } from '#src/shared/model/desk-measures.ts';
import type { ScreenPreset } from '#src/shared/model/screen-preset.ts';
import type { ScreenUseState } from '#src/shared/model/screen-use-state.ts';

/**
 * Reads a JSON text; a fixture that is no JSON is a broken test, so a defect.
 */
export const readJson = (text: string) => {
  return Schema.decodeEffect(Schema.fromJsonString(Schema.Json))(text).pipe(Effect.orDie);
};

/**
 * The requests and answers `docs/remote-control.md` ("A session with the stage") quotes from a running stage behind its
 * guard (Unreal 5.9.0, 21 December 2026; from a run of 22 December `setLasers` of a stage of version 2 of the API, from
 * one of 24 December `setPixelLines` and `setStrobes` of a stage of version 6, and from one of 25 December `setFlashes`
 * of a stage of version 7), each verbatim, the answers as the stage sent them with their whitespace taken out. TODO:
 * `api`, `firstState` and `statePush` are of version 7 with the presets, the screens and the flash forecast of version
 * 8 and the push's `Extent` written in by hand, and the colours are without their alpha: record them from a running
 * stage of version 8. `firstState` is `GetState` of a stage nobody has programmed yet, `statePush` the push a
 * subscriber received at once, and the `…Refused` answers what the guard said to a field past its range, a function of
 * another class and a read of another property. The client is checked against what the engine really took and answered.
 */
const SESSION_TEXT = unindent`
  {
    "api": {"ReturnValue":{"Version":8,"WebSocketMessages":["stage.subscribe","stage.unsubscribe"]}},
    "firstState": {"ReturnValue":{"Seconds":5.4116560436785219,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":11.544866226514181,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.5,"B":0.25}},{"Name":"Accent","Color":{"R":0.25,"G":0,"B":1}}],"ScreenPresets":[],"Screens":[],"bAreScreensHeldBack":false,"MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true}},
    "fixtureIndexRefused": {"errorMessage":"Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.","field":"Command.Fixtures[1].Index"},
    "functionRefused": {"errorMessage":"K2_DestroyActor on /Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage is not a function of the stage actor; only the stage actor's own functions are called."},
    "nextAct": {"Command": {}},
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
    "setTransport": {"Command": {"Seconds": 16.25, "bIsPlaying": false, "Rate": 1}},
    "setTrusses": {"Command": {"Rails": [{"Index": 3, "Parameters": {"Height": {"Height": 12}, "Tilt": {"Tilt": 10}}}], "Flown": []}},
    "setTrussesAnswer": {"Command":{"Rails":[{"Index":3,"Parameters":{"Height":{"Height":12},"Tilt":{"Tilt":10},"Travel":{}}}],"Flown":[]}},
    "setView": {"Command": {"View": "Crane", "Yaw": 0, "Pitch": 0, "Zoom": 1.5}},
    "statePush": {"Type":"StageStateChanged","Extent":"Whole","State":{"Seconds":31.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":66.666666666666671,"Act":2,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.5,"B":0.25}},{"Name":"Accent","Color":{"R":0.25,"G":0,"B":1}}],"ScreenPresets":[],"Screens":[],"bAreScreensHeldBack":false,"MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true}}
  }
`;

/**
 * The palette's two presets as the session's state and its push hold them.
 */
export const SESSION_PALETTE: readonly ColourPreset[] = [
  {
    color: {
      blue: Level.make(0.25),
      green: Level.make(0.5),
      red: Level.make(1),
    },
    name: PresetName.make('Key'),
  },
  {
    color: {
      blue: Level.make(1),
      green: Level.make(0),
      red: Level.make(0.25),
    },
    name: PresetName.make('Accent'),
  },
];

/**
 * The screen presets of the session's state and its push: none is stored.
 */
export const SESSION_SCREEN_PRESETS: readonly ScreenPreset[] = [];

/**
 * What the session's state and its push hold on the LED panels: nothing is programmed there.
 */
export const SESSION_SCREENS: readonly ScreenUseState[] = [];

/**
 * The quotes by their names: the parameters of each call (`setFixtures`, …) and the answers (`…Answer`, the refusals,
 * the state and its push).
 */
const SessionQuotes = Schema.Struct({
  api: Schema.Json,
  firstState: Schema.Json,
  fixtureIndexRefused: Schema.Json,
  functionRefused: Schema.Json,
  nextAct: Schema.Json,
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
  statePush: Schema.Json,
});

/**
 * The session's quotes; a quote that is no JSON is a broken fixture, so a defect.
 */
export const sessionQuotes = Schema.decodeEffect(Schema.fromJsonString(SessionQuotes))(SESSION_TEXT).pipe(Effect.orDie);

/**
 * The body of a call of a function of the stage actor, as the document quotes it: the object path, the function, its
 * parameters and no transaction.
 */
export const stageCallOf = (functionName: string, parameters: Schema.Json) => {
  return {
    functionName,
    generateTransaction: false,
    objectPath: '/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage',
    parameters,
  };
};
