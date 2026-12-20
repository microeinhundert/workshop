import { unindent } from '@microeinhundert/effect-kit';
import { Effect, Schema } from 'effect';

/**
 * Reads a JSON text; a fixture that is no JSON is a broken test, so a defect.
 */
export const readJson = (text: string) => {
  return Schema.decodeEffect(Schema.fromJsonString(Schema.Json))(text).pipe(Effect.orDie);
};

/**
 * The requests and answers `docs/remote-control.md` ("A session with the stage") quotes from a running stage (Unreal
 * 5.9.0, 20 December 2026), each verbatim but for one field: `firstState` (`GetState` a third of a second after the
 * start) and `statePush` (the push a subscriber received at once) gain `TrussesSource`, since the first run came before
 * the `Trusses` channel and `FPerihelionStageState` has carried the field since. The client is checked against what the
 * engine really took and answered.
 */
const SESSION_TEXT = unindent`
  {
    "firstState": {"ReturnValue":{"Seconds":3.118306960415441,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":6.6523881822196076,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback"}},
    "nextAct": {"Command": {}},
    "readSeconds": {"Seconds": 16.25},
    "releaseAll": {"Command": {}},
    "releaseAllAnswer": {"Command": {"Channels": []}},
    "releaseFixtures": {"Command": {"Channels": ["Fixtures"]}},
    "secondsRefused": {"errorMessage": "Property is not writeable because it has the EditConst flag."},
    "setFixtures": {"Command": {"Fixtures": [{"Group": {"Group": "Rails"}, "Index": {"Index": 3}, "Parameters": {"Pan": {"Pan": 30}, "Tilt": {"Tilt": 45}, "Dimmer": {"Dimmer": 1}, "Zoom": {"Zoom": 12}}}, {"Id": {"Id": 7}, "Parameters": {"Shutter": {"Shutter": 0}}}]}},
    "setLasers": {"Command": {"Lasers": [{"Index": 1, "Parameters": {"Pattern": {"Pattern": "Comb"}, "Level": {"Level": 0.5}}}]}},
    "setShow": {"Command": {"Clock": {"Act": {"Act": 4}}, "Palette": {"Primary": {"Primary": {"R": 1, "G": 0.1, "B": 0.05, "A": 1}}}, "Effects": {"Flames": {"StartSeconds": {"StartSeconds": 61}, "DurationSeconds": {"DurationSeconds": 1.9}}}}},
    "setTransport": {"Command": {"Seconds": 16.25, "bIsPlaying": false, "Rate": 1}},
    "setTrusses": {"Command": {"Rails": [{"Index": 3, "Parameters": {"Height": {"Height": 12}, "Tilt": {"Tilt": 10}}}], "Flown": []}},
    "setTrussesAnswer": {"Command": {"Rails": [{"Index": 3, "Parameters": {"Height": {"Height": 12}, "Tilt": {"Tilt": 10}, "Travel": {}}}], "Flown": []}},
    "setView": {"Command": {"View": "Crane", "Yaw": 0, "Pitch": 0, "Zoom": 1.5}},
    "statePush": {"Type":"StageStateChanged","State":{"Seconds":16.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":34.666666666666664,"Act":1,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback"}}
  }
`;

/**
 * The quotes by their names: the parameters of each call (`setFixtures`, …) and the answers (`…Answer`, the refusal,
 * the state and its push).
 */
const SessionQuotes = Schema.Struct({
  firstState: Schema.Json,
  nextAct: Schema.Json,
  readSeconds: Schema.Json,
  releaseAll: Schema.Json,
  releaseAllAnswer: Schema.Json,
  releaseFixtures: Schema.Json,
  secondsRefused: Schema.Json,
  setFixtures: Schema.Json,
  setLasers: Schema.Json,
  setShow: Schema.Json,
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
