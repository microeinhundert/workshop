# The stage's Remote Control API

The Director (the browser app that plays a Show) drives the Stage over Unreal's Remote Control API: it calls the functions of one actor, the stage actor, each with one struct in a lighting desk's vocabulary. This page is the reference for every function, field, range and unit, and it quotes real requests and answers from a running stage.

## Where it listens

The game serves Remote Control only on the loopback address (ADR 0037), started by `-RCWebControlEnable` (`npm run unreal:game` passes it):

- HTTP on `127.0.0.1:30010`: `PUT /remote/object/call` calls a function, `GET /remote/info` lists the routes.
- WebSocket on `127.0.0.1:30020`: the same calls as messages (`{"MessageName": "http", "Parameters": {"RequestId": 1, "URL": "/remote/object/call", "Verb": "PUT", "Body": {…}}}`, answered with `{"RequestId": 1, "ResponseCode": 200, "ResponseBody": {…}}`), and the stage's own state push ([below](#state-push)).

`Config/DefaultRemoteControl.ini` allows function calls on the stage actor's class only (`APerihelionStage`); a call on any other object answers 400. Console commands and Python stay off.

## The stage actor

Every call names the stage actor's object path and passes its struct as the parameter `Command`:

```json
{
  "objectPath": "/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage",
  "functionName": "SetView",
  "parameters": { "Command": { "View": "Crane", "Zoom": 2 } },
  "generateTransaction": false
}
```

`APerihelionStage::ObjectPath()` holds the path; the actor's name is `PerihelionStage`. A field left out of a command takes its default, and for the programmer's commands (`SetShow`, `SetFixtures`, `SetTrusses`, `SetLasers`) a field left out is not programmed at all. A value outside its range is clamped into it. A command answers with the `Command` it read, which shows what the stage took; `GetState` answers `{"ReturnValue": {…}}`.

### Optional fields

Every field of the programmer's commands is optional (a `TOptional` in C++), and Remote Control reads an optional only as an object that repeats the field's name: `{"Dimmer": {"Dimmer": 1}}` programs the dimmer, `{"Dimmer": {}}` or no `Dimmer` leaves it out. A bare value (`{"Dimmer": 1}`) is not read: the call still answers 200, with the field empty in the echoed `Command`, and nothing is programmed. Read the echo to see what the stage took. The fields of `SetTransport`, `SetView` and `Release`, the entries' `Index` of `SetTrusses` and `SetLasers`, and the groups of fields (`Clock`, `Palette`, `Cue`, `Screens`, `Effects`, `Parameters`) are plain.

## Units

- **Positions**: the stage plan, in metres: x across the stage, positive to the audience's right; y up from the hall floor; z toward the audience from the centre line, 16.9 m downstage of the LED wall.
- **Angles**: degrees.
- **Colours**: `{"R", "G", "B", "A"}`, linear 0 to 1; alpha is ignored and written as 1.
- **Time**: seconds on the Score's timeline (90 s: six Acts of 15 s, 32 beats each at 128 BPM), and beats.
- **Enumerators**: by name, as below (each one's display name is its name).

## Playback and the programmer

The stage plays its built-in Score as a desk's **playback**. What the Director sets with `SetShow`, `SetFixtures`, `SetTrusses` and `SetLasers` goes into the desk's **programmer**, which overrides playback field by field: a Fixture whose dimmer is programmed keeps playback's pan, tilt and colour until those are programmed too. Values stay in the programmer until the Director **releases** their channel with `Release`; then playback plays the channel again from the transport's moment. A Director that goes silent leaves its values where they are.

The programmer lays itself over the show model in two steps. The show's state (`SetShow`) goes over the Score's state first, and playback builds the rig's frame from the state as programmed: a programmed act plays that act's Looks, a programmed beat moves every chase and truss, a programmed palette colours every Fixture. The rig's values (`SetTrusses`, `SetFixtures`, `SetLasers`) then go over that frame: a Fixture on a programmed Rail or Flown batten hangs and aims from the truss as programmed, and a programmed laser projector's beams follow its programmed look.

There are four channels: `Show`, `Fixtures`, `Trusses` and `Lasers`. `GetState` says, per channel, whether its values come from `Playback` or the `Programmer`.

Every command struct mirrors a type of the show model (`Source/Perihelion/Public/ShowFrame.h`) field for field, by the same names: `FPerihelionShowParameters` mirrors `FShowState`, `FPerihelionFixtureParameters` `FFixtureState`, `FPerihelionTrussParameters` `FTrussState` and `FPerihelionLaserParameters` `FLaserState`, and each enum the model's of the same name. The build fails when the two part (`Source/Perihelion/Private/Stage/Mirrors.cpp`).

## Functions

### SetTransport

`Command`: `FPerihelionTransport`. Moves the transport and sets whether and how fast it plays.

| Field        | Type   | Range and unit                                                                            | Default |
| ------------ | ------ | ----------------------------------------------------------------------------------------- | ------- |
| `Seconds`    | number | the moment, seconds, 0 up to 90; wrapped into the timeline                                | 2.8     |
| `bIsPlaying` | bool   | whether it plays on from there                                                            | true    |
| `Rate`       | number | a multiple of real time, 0 or more: 1 is the Score's 128 BPM, 120/128 plays it at 120 BPM | 1       |

### NextAct

`Command`: `FPerihelionNextAct`, empty (`{}`). Jumps to 1.25 s into the next Act (after the last, the first), playing or held as before.

### SetShow

`Command`: `FPerihelionShowParameters` (`FShowState`), six groups of optional fields. Whether the solo set shows is the View's (`SetView`), not the programmer's.

`Clock` (`FShowClock`), where the Score stands as the Looks see it; the transport moves the Score, and a programmed field holds what every Look reads, whatever the transport's moment, so a Director that follows a track programs its beat here:

| Field        | Type   | Range and unit                                                      |
| ------------ | ------ | ------------------------------------------------------------------- |
| `Seconds`    | number | the show time the Looks animate on, seconds, 0 to 90                |
| `Tempo`      | number | beats per minute, 0 or more                                         |
| `Beat`       | number | the beat with its fraction, 0 to 192                                |
| `Pulse`      | number | the kick's envelope, 0 to 1: 1 on each beat, falling until the next |
| `Bar`        | int    | 0 to 47                                                             |
| `Phrase`     | int    | 0 to 11                                                             |
| `PhraseBeat` | number | the beats into the Phrase, 0 to 16; the answer Cue runs from 8      |
| `Act`        | int    | 0 to 5, whose Looks play                                            |

`Palette` (`FShowPalette`): `Primary`, the key colour (the apron, the Rails, the screens' highlights), and `Secondary`, the accent (the rear truss, the ladders, the back row, the screens' depths).

`Cue` (`FCueState`), the Phrase's answer Cue: `Cue` (`FAnswerCue`: `Focus`, one of `Open`, `Cross`, `Halo`, `Relay`, `Blade`, `Iris`; `Motif`, the LED wall's graphic, one of `Wipe`, `Diamond`, `Ripple`, `Wave`, `Diagonals`, `Box`; `BackdropLevel`, 0 to 1; `Laser`, one of `Sheet`, `Split`, `Off`, `Orbit`; `Gel`, a colour), `Level`, how far it has taken over, 0 to 1, and `Beat`, the beats since it began, −8 to 8.

`Screens` (`FScreenState`): `Look`, one of `Corona`, `Horizon`, `Rings`, `Chevron`, `AmberStripes`, `MagentaStripes`; `Motif`; `MotifLevel`, 0 to 1; `BackdropLevel`, 0 to 1.

`Effects` (`FEffectsState`): `Flames`, `Sparks` and `Jets`, each an effect cue (`FEffectCue`: `bIsRunning`; `StartSeconds`, 0 to 90; `DurationSeconds`; `Elapsed`, seconds); `FlameLevel`, the fireballs' brightness, 0 to 1, which lights the stage and dims the heads; `JetMask`, which CO2 jets blast, bit j for jet j, 0 to 63 (0 to 2 on the audience's left from the centre out, 3 to 5 on the right). To fire an effect, program its `StartSeconds` (and its `DurationSeconds` where playback's does not suit): from then on its `Elapsed` and `bIsRunning` follow the show time, unless they are programmed too.

`bAreBafflesFlownIn`: whether the three baffles close the space over the rig.

```json
{ "Command": { "Clock": { "Act": { "Act": 4 } }, "Palette": { "Primary": { "Primary": { "R": 1, "G": 0.1, "B": 0.05, "A": 1 } } }, "Effects": { "Flames": { "StartSeconds": { "StartSeconds": 61.25 }, "DurationSeconds": { "DurationSeconds": 1.9 } } } } }
```

### SetFixtures

`Command`: `FPerihelionFixtures`, `{"Fixtures": [entry, …]}`. Entries apply in order; a later entry wins where two name the same Fixture, and an entry that names no Fixture is skipped. An entry names Fixtures by `Id`, or by `Group` and `Index`, or a whole `Group` without `Index`, and carries the `Parameters` to program:

| Entry field  | Type   | Range                                                                         |
| ------------ | ------ | ----------------------------------------------------------------------------- |
| `Id`         | int    | 0 to 383, the place in `RigLayout::Fixtures()`; wins over `Group` and `Index` |
| `Group`      | enum   | `EPerihelionFixtureGroup` (`EFixtureGroup`), below                            |
| `Index`      | int    | from 0 within the group                                                       |
| `Parameters` | object | `FPerihelionFixtureParameters` (`FFixtureState`), below                       |

| Parameter | Type   | Range and unit                                                                                                        |
| --------- | ------ | --------------------------------------------------------------------------------------------------------------------- |
| `Pan`     | number | degrees about the base's axis, −180 to 180: 0 faces the audience, positive turns toward the base's +x                 |
| `Tilt`    | number | degrees from the base's axis, 0 to 180: 0 points straight out of the base (up when upright, down when hung), 90 level |
| `Dimmer`  | number | 0 (dark) to 1                                                                                                         |
| `Color`   | colour | linear RGB                                                                                                            |
| `Zoom`    | number | the beam's full angle, degrees, 0 to 90                                                                               |
| `Shutter` | number | 0 (closed) to 1 (open)                                                                                                |

| `Group`       | Fixtures                              | Ids        |
| ------------- | ------------------------------------- | ---------- |
| `Apron`       | 55 along the front edge of the stage  | 0 to 54    |
| `RearTruss`   | 65 of the rear truss                  | 55 to 119  |
| `Rails`       | 49 on the seven Rails, seven each     | 120 to 168 |
| `Ladders`     | 26 on the two side ladders            | 169 to 194 |
| `BackRow`     | 29 of the back row                    | 195 to 223 |
| `FlownFront`  | 48 on the front bank of Flown battens | 224 to 271 |
| `FlownSecond` | 32 on the second bank                 | 272 to 303 |
| `FlownThird`  | 48 on the third bank                  | 304 to 351 |
| `FlownRear`   | 32 on the rear bank, farthest out     | 352 to 383 |

### SetTrusses

`Command`: `FPerihelionTrusses`, `{"Rails": [entry, …], "Flown": [entry, …]}`, each entry `{"Index": i, "Parameters": {…}}`: a Rail 0 to 6 from the audience's left, a Flown batten 0 to 19 in `RigLayout::FlownBattens()` order; an entry outside the range is skipped. The Fixtures a truss carries move with it.

| Parameter | Type   | Range and unit                                                                                             |
| --------- | ------ | ---------------------------------------------------------------------------------------------------------- |
| `Height`  | number | the centre's height above the hall floor, metres, 0 to 30                                                  |
| `Tilt`    | number | degrees about the stage plan's z axis, −45 to 45: positive raises the end on the audience's right          |
| `Travel`  | number | how far a Flown batten has come down toward the audience, 0 (flown out) to 1 (low trim); a Rail ignores it |

### SetLasers

`Command`: `FPerihelionLasers`, `{"Lasers": [{"Index": 0, "Parameters": {…}}, …]}`. `Index` is the projector, 0 to 5: the low pair, the wing pair, the upper pair, each left before right; an entry outside that range is skipped. The projector's beams follow its look.

| Parameter  | Type   | Range and unit                                                                  |
| ---------- | ------ | ------------------------------------------------------------------------------- |
| `Pattern`  | enum   | the fan, `Sway`, `Comb`, `Tunnel` or `Ladder`, each pair drawing it its own way |
| `Phase`    | number | the pattern's movement, degrees (playback turns it once every 16 beats)         |
| `Color`    | colour | linear RGB                                                                      |
| `Level`    | number | the output, 0 to 1                                                              |
| `bIsCued`  | bool   | whether the answer Cue's laser look runs on this projector                      |
| `CueLevel` | number | how far the Cue's look has taken over the beams, 0 to 1                         |
| `Cue`      | enum   | the Cue's look, `Sheet`, `Split`, `Off` or `Orbit`                              |
| `CuePhase` | number | the Cue look's movement, degrees (playback turns it once every 8 beats)         |

### Release

`Command`: `FPerihelionRelease`, `{"Channels": ["Fixtures", …]}`. Clears every value the programmer holds on the channels named (`Show`, `Fixtures`, `Trusses`, `Lasers`), so playback plays them again; an empty list releases every channel.

### SetView

`Command`: `FPerihelionViewCommand`. A View is the watcher's choice, so playback never changes it.

| Field   | Type   | Range and unit                                                              | Default |
| ------- | ------ | --------------------------------------------------------------------------- | ------- |
| `View`  | enum   | `Floor`, `InCrowd`, `Crane`, `Booth`, `Solo`, `Stage`, `Hall` or `FrontRow` | `Floor` |
| `Yaw`   | number | degrees added to the View's turn, positive to the left                      | 0       |
| `Pitch` | number | degrees added to the View's tilt, −75 to 70, positive up                    | 0       |
| `Zoom`  | number | 1 to 7, a multiple of the lens's focal length                               | 1       |

`Solo` shows the solo set alone, with its own palette and no Cue or effects.

### GetState

`Command`: none (`"parameters": {}`). Answers `FPerihelionStageState` as `ReturnValue`:

| Field            | Type   | Meaning                                                                              |
| ---------------- | ------ | ------------------------------------------------------------------------------------ |
| `Seconds`        | number | the transport's moment, seconds                                                      |
| `bIsPlaying`     | bool   | whether it plays                                                                     |
| `Rate`           | number | its rate                                                                             |
| `Tempo`          | number | beats per minute: the programmed clock's, or 128 times the rate                      |
| `Beat`           | number | the beat the Looks stand on, 0 up to 192: the programmed clock's, or the transport's |
| `Act`            | int    | the Act played, 0 to 5: the programmed clock's, or the transport's                   |
| `View`           | enum   | the View                                                                             |
| `Yaw`, `Pitch`   | number | the watcher's added turn and tilt, degrees                                           |
| `Zoom`           | number | the zoom                                                                             |
| `ControlSource`  | enum   | `Programmer` while the programmer holds any value, `Playback` otherwise              |
| `ShowSource`     | enum   | the same for the `Show` channel                                                      |
| `FixturesSource` | enum   | the same for the `Fixtures` channel                                                  |
| `TrussesSource`  | enum   | the same for the `Trusses` channel                                                   |
| `LasersSource`   | enum   | the same for the `Lasers` channel                                                    |

The stage actor's properties `Seconds`, `View` and `ControlSource` can also be read (`PUT /remote/object/property` with `READ_ACCESS`) and never written.

## State push

A WebSocket client of `127.0.0.1:30020` subscribes to the stage's state with `{"MessageName": "stage.subscribe", "Parameters": {}}` and ends it with `stage.unsubscribe`. It then receives `{"Type": "StageStateChanged", "State": {…}}` at once, and again whenever the state changed, at most ten times a second; `State` has exactly the fields `GetState` answers with. The two routes take nothing else and change nothing on the stage; the stage pushes nothing to a client that did not subscribe, and a closed connection ends its subscription.

## Command line

A run holds a View and moment from the start, so a capture shows the same picture every time: `-PerihelionView=<View>` (its name, or in kebab case, `in-crowd`), `-PerihelionTime=<seconds>` and `-PerihelionPaused`. A value the stage cannot read is logged (`LogPerihelionStage`) and ignored.

## A session with the stage

Real requests and answers, sent from Node to a game started with `-game -RCWebControlEnable -PerihelionView=Floor -PerihelionTime=2.8` (Unreal 5.9.0, 20 December 2026). Every call is a `PUT /remote/object/call` with the stage's `objectPath` and `"generateTransaction": false`, shown here by its function and parameters; the answers are condensed. The first run came before the `Trusses` channel, so its `GetState` answers have no `TrussesSource`; the second run's have.

`GET /remote/info` answers 200 with the routes (`/remote/object/call`, `/remote/object/property`, `/remote/batch`, the preset routes and others) and `"ActivePreset": {"Name": "None"}`.

`GetState`, a third of a second after the start:

```json
{
  "ReturnValue": {
    "Seconds": 3.118306960415441,
    "bIsPlaying": true,
    "Rate": 1,
    "Tempo": 128,
    "Beat": 6.6523881822196076,
    "Act": 0,
    "View": "Floor",
    "Yaw": 0,
    "Pitch": 0,
    "Zoom": 1,
    "ControlSource": "Playback",
    "ShowSource": "Playback",
    "FixturesSource": "Playback",
    "LasersSource": "Playback"
  }
}
```

`SetTransport` `{"Command": {"Seconds": 16.25, "bIsPlaying": false, "Rate": 1}}` answers 200 with the same `Command`; `GetState` then answers `"Seconds": 16.25, "bIsPlaying": false, "Beat": 34.666666666666664, "Act": 1`. `SetView` `{"Command": {"View": "Crane", "Yaw": 0, "Pitch": 0, "Zoom": 1.5}}` answers 200, and `GetState` `"View": "Crane", "Zoom": 1.5`; the capture written after it has its camera at (−4200, 481.1, 751.7) cm, pitch 0.29°, yaw −6.53°: the Crane at 16.25 s.

The programmer on the show model, from a second run held at 61.25 s (the answers' `ReturnValue` cut to what changed):

```json
SetShow     {"Command": {"Clock": {"Act": {"Act": 4}}, "Palette": {"Primary": {"Primary": {"R": 1, "G": 0.1, "B": 0.05, "A": 1}}},
              "Effects": {"Flames": {"StartSeconds": {"StartSeconds": 61}, "DurationSeconds": {"DurationSeconds": 1.9}}}}}
SetFixtures {"Command": {"Fixtures": [
              {"Group": {"Group": "Rails"}, "Index": {"Index": 3}, "Parameters": {"Pan": {"Pan": 30}, "Tilt": {"Tilt": 45}, "Dimmer": {"Dimmer": 1}, "Zoom": {"Zoom": 12}}},
              {"Id": {"Id": 7}, "Parameters": {"Shutter": {"Shutter": 0}}}]}}
SetTrusses  {"Command": {"Rails": [{"Index": 3, "Parameters": {"Height": {"Height": 12}, "Tilt": {"Tilt": 10}}}], "Flown": []}}
SetLasers   {"Command": {"Lasers": [{"Index": 1, "Parameters": {"Pattern": {"Pattern": "Comb"}, "Level": {"Level": 0.5}}}]}}
GetState    → "Act": 4, "ControlSource": "Programmer", "ShowSource": "Programmer", "FixturesSource": "Programmer", "TrussesSource": "Programmer", "LasersSource": "Programmer"
Release     {"Command": {"Channels": ["Fixtures"]}}
GetState    → "FixturesSource": "Playback", every other source "Programmer"
NextAct     {"Command": {}}
GetState    → "Seconds": 76.25, "Beat": 162.66666666666666, "Act": 4 (the programmed Act holds)
Release     {"Command": {}}  → {"Command": {"Channels": []}}
GetState    → "Act": 5, every source "Playback"
```

Each answer echoes the whole `Command`, every optional either `{}` or holding what the stage took: the `SetTrusses` above answered `{"Command": {"Rails": [{"Index": 3, "Parameters": {"Height": {"Height": 12}, "Tilt": {"Tilt": 10}, "Travel": {}}}], "Flown": []}}`. The same `SetShow` with a bare value (`{"Clock": {"Act": 4}}`) answered 200 with `"Act": {}` in the echo and programmed nothing ([Optional fields](#optional-fields)).

What is refused, each with 400:

```json
PUT /remote/object/property {"access": "WRITE_ACCESS", "propertyName": "Seconds", …}
→ {"errorMessage": "Property is not writeable because it has the EditConst flag."}
PUT /remote/object/call {"objectPath": "/Game/Maps/Stage.Stage:PersistentLevel.Haze.HeightFogComponent0", "functionName": "SetFogDensity", …}
→ {"errorMessage": "Executing function 'ExponentialHeightFogComponent SetFogDensity' is not allowed by remote control settings. (see 'Custom Allowed Remote Function Calls' or 'Allow Any Remote Function Call')"}
PUT /remote/object/call {"objectPath": "/Script/Engine.Default__KismetSystemLibrary", "functionName": "ExecuteConsoleCommand", …}
→ {"errorMessage": "Executing function 'KismetSystemLibrary ExecuteConsoleCommand' is not allowed by remote control settings. …"}
```

Reading `Seconds` with `READ_ACCESS` answers 200 `{"Seconds": 16.25}`.

The WebSocket, in the first run, in order: the client sent `stage.subscribe` and received the push at once; then an `http` message with `SetTransport` (46.25 s, playing) and one with `GetState`, answered by `RequestId`; then `stage.unsubscribe`:

```json
{"Type":"StageStateChanged","State":{"Seconds":16.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":34.666666666666664,"Act":1,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","LasersSource":"Playback"}}
{"RequestId": 1, "ResponseCode": 200, "ResponseBody": {"Command": {"Seconds": 46.25, "bIsPlaying": true, "Rate": 1}}}
{"RequestId": 2, "ResponseCode": 200, "ResponseBody": {"ReturnValue": {"Seconds": 46.250149703942327, "bIsPlaying": true, …, "Act": 3, "View": "Crane", …}}}
```

That run's world stood still for a capture, and the push then counted the world's time, so no further push came; it counts real time now. In a free-running game a subscriber received 19 pushes in the 2 s the transport played (about ten a second, `Seconds` running from 30.56 to 32.43), none in the 1.5 s it was held, one (`"View": "Hall"`) after a `SetView`, and none in the 2 s after `stage.unsubscribe`; with the world held still by a capture, 19 pushes came in the same 2 s.

`/remote/info` lists the HTTP routes only, not the WebSocket messages `stage.subscribe` and `stage.unsubscribe`.
