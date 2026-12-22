# The stage's Remote Control API

The Director (the browser app that plays a Show) drives the Stage over Unreal's Remote Control API: it calls the functions of one actor, the stage actor, each with one struct in a lighting desk's vocabulary. This page is the reference for every function, field, range and unit, and it quotes real requests and answers from a running stage.

## Where it listens

The game serves Remote Control only on the loopback address (ADR 0037), started by `-RCWebControlEnable` (`npm run unreal:game` passes it):

- HTTP on `127.0.0.1:30010`: `PUT /remote/object/call` calls a function, `GET /remote/info` lists the routes.
- WebSocket on `127.0.0.1:30020`: the same calls as messages (`{"MessageName": "http", "Parameters": {"RequestId": 1, "URL": "/remote/object/call", "Verb": "PUT", "Body": {…}}}`, answered with `{"RequestId": 1, "ResponseCode": 200, "ResponseBody": {…}}`), and the stage's own state push ([below](#state-push)).

What reaches the stage (ADR 0037):

- **Routes.** `GET /remote/info`, `PUT /remote/object/call` on the stage actor's own ten functions, and reads of the stage actor's state (`PUT /remote/object/property` with `READ_ACCESS` and one of `Seconds`, `View` and `ControlSource` as `propertyName`). Every other route (`/remote/batch`, the presets, `/remote/object/describe`, the search) answers 403, and so do a property write and a read of any other property or object.
- **Functions.** `Config/DefaultRemoteControl.ini` names the ten one by one; an inherited function (`K2_DestroyActor`, `SetActorHiddenInGame`, `SetActorTickEnabled`) or a function of any other object answers 403. Console commands and Python stay off.
- **Values.** A command with a field its struct does not have, an optional field as a bare value, a value of the wrong kind, an enumerator its enum does not name, a fraction for a whole number, a number that is not finite or one outside its field's range answers 403 with Remote Control's own `{"errorMessage": "<why>"}`, which starts with the field's path, and the path again as `field`, so a client need not read it out of the sentence: `{"errorMessage": "Command.Fixtures[3].Parameters.Pan is 400, outside -270 to 270.", "field": "Command.Fixtures[3].Parameters.Pan"}`. Nothing of a refused command is taken. No value is clamped: a value is in its range or refused; the moment (`SetTransport`'s `Seconds`), the watcher's turn (`SetView`'s `Yaw`) and the lasers' phases take any finite number and are wrapped into a loop or a circle.
  - **The field.** It is the path the stage reads: each name as the struct declares it, whatever case the request wrote (`Pan` for a request's `pan`), a colour's channel in capitals (`Command.Palette.Primary.R`), and a name the struct does not have as the request wrote it (`Command.Fixtures[0].Parameters.spin`). A parameter the function does not take is its own field (`Command is no parameter of GetState.`), and a `SetLasers` entry that names no projector is the entry (`Command.Lasers[1]`).
  - **No field.** A refused route, property request or function, and a body or `parameters` that is not an object, concern the request as a whole: their answer holds `errorMessage` alone.
- **Browsers.** A request from a browser passes only from the Director's page, `http://127.0.0.1:5173` (`AllowedOrigin`); any other page's request and CORS preflight answer 401, so a website open in the browser cannot drive the stage. A request without an origin (curl, Node) passes. The guard's 403 carries the CORS headers the engine's own answers carry (`Access-Control-Allow-Origin: http://127.0.0.1:5173`, `-Allow-Methods`, `-Allow-Headers` and `-Max-Age`), so the Director's page reads a refusal's `field`; it carries them to a request without an origin too, as the engine's answers do, and never to another origin's, which the engine refuses before the guard.
- **Bodies.** A `PUT` carries `Content-Length`: the engine's HTTP server reads no chunked body, and answers a `PUT` without the header 411 (`errors.com.epicgames.httpserver.missing_content_length_header`) before Remote Control or the guard sees it, then closes the connection ([the second session](#a-second-session)). A browser's `fetch` and Node's set the header for a body of known length, which is how the client sends every request.
- **WebSocket.** Only the `http` message (which passes the same guard), `batch`, `compression.change` and the stage's `stage.subscribe` and `stage.unsubscribe`; the messages that reach objects past the guard (`object.call`, `preset.property.modify`, the presets' and actors' subscriptions, the transactions) are unbound.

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

`APerihelionStage::ObjectPath()` holds the path; the actor's name is `PerihelionStage`. A field left out of a command takes its default, and for the programmer's commands (`SetShow`, `SetFixtures`, `SetTrusses`, `SetLasers`) a field left out is not programmed at all. A value outside its range is refused with the whole command ([above](#where-it-listens)). A command answers with the `Command` it read, which shows what the stage took; `GetState` answers `{"ReturnValue": {…}}`.

### Optional fields

Every field of the programmer's commands is optional (a `TOptional` in C++), and Remote Control reads an optional only as an object that repeats the field's name: `{"Dimmer": {"Dimmer": 1}}` programs the dimmer, `{"Dimmer": {}}` or no `Dimmer` leaves it out. A bare value (`{"Dimmer": 1}`), which Remote Control itself would drop without a word, answers 403 naming the field (`Command.Fixtures[0].Parameters.Dimmer is optional, so it is {} or {"Dimmer": <value>}; a bare value is not read.`). The engine's 5.9 source decides this form:
`FStructDeserializer::Deserialize` (`Engine/Source/Runtime/Serialization/Private/StructDeserializer.cpp`) reads a bare value as a scalar (lines 299 to 315) and hands it, with the optional as its property, to the backend's `ReadProperty`: Remote Control's `FRCJsonStructDeserializerBackend::ReadProperty` (`Plugins/VirtualProduction/RemoteControl/Source/WebRemoteControl/Private/Serialization/RCJsonStructDeserializerBackend.cpp`, line 141), which passes what it does not handle to the JSON backend's (line 203, `Backends/JsonStructDeserializerBackend.cpp`). Neither has a case for an optional, so the read fails, is logged only at the `Verbose` level (line 313) and the value is dropped silently.

An object opens the optional (lines 436 to 441, which mark it unset) and reads its one value into it whatever that value is named (lines 288 to 298), so the guard holds the strictest reading of the one form the engine takes and refuses any other inner name (`Command.Fixtures[0].Parameters.Dimmer is optional, so it is {} or {"Dimmer": <value>}, not {"Value": ...}.`); the case of the name is free.

A request preprocessor sees the request as `const`, so no stage code can rewrite a bare value before Remote Control reads it. The fields of `SetTransport`, `SetView` and `Release`, the entries' `Index` of `SetTrusses` and `SetLasers`, and the groups of fields (`Clock`, `Palette`, `Cue`, `Screens`, `Effects`, `Parameters`) are plain.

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

| Field        | Type   | Range and unit                                                                         | Default |
| ------------ | ------ | -------------------------------------------------------------------------------------- | ------- |
| `Seconds`    | number | the moment, seconds, 0 up to 90; wrapped into the timeline                             | 2.8     |
| `bIsPlaying` | bool   | whether it plays on from there                                                         | true    |
| `Rate`       | number | a multiple of real time, 0 to 8: 1 is the Score's 128 BPM, 120/128 plays it at 120 BPM | 1       |

Held (`bIsPlaying` false, or a `Rate` of 0), the show stands at its moment while the rig's devices run on in real time, as a real rig keeps strobing and spinning with its timecode stopped: a head finishes its move and keeps flashing, a gobo keeps turning, a flame burns out; a laser's figure stands, since the eye sees the mean of its scans. A capture's hold (`-PerihelionPaused`, [below](#command-line)) is another state, which no command enters: there every device stands with the moment, so a capture of one moment is the same picture every time; `SetTransport` ends it.

### NextAct

`Command`: `FPerihelionNextAct`, empty (`{}`). Jumps to 1.25 s into the next Act (after the last, the first), playing or held as before.

### SetShow

`Command`: `FPerihelionShowParameters` (`FShowState`), six groups of optional fields. Whether the solo set shows is the View's (`SetView`), not the programmer's.

`Clock` (`FShowClock`), where the Score stands as the Looks see it; the transport moves the Score, and a programmed field holds what every Look reads, whatever the transport's moment, so a Director that follows a track programs its beat here:

| Field        | Type   | Range and unit                                                                           |
| ------------ | ------ | ---------------------------------------------------------------------------------------- |
| `Seconds`    | number | the show time the Looks animate on, seconds, 0 to 90                                     |
| `Tempo`      | number | beats per minute, 0 to 300                                                               |
| `Beat`       | number | the beat with its fraction, 0 to 192                                                     |
| `Pulse`      | number | the kick's envelope, 0 to 1: up to 1 within a sixth of each beat, falling until the next |
| `Bar`        | int    | 0 to 47                                                                                  |
| `Phrase`     | int    | 0 to 11                                                                                  |
| `PhraseBeat` | number | the beats into the Phrase, 0 to 16; the answer Cue runs from 8                           |
| `Act`        | int    | 0 to 5, whose Looks play                                                                 |

`Palette` (`FShowPalette`): `Primary`, the key colour (the apron, the Rails, the screens' highlights), and `Secondary`, the accent (the rear truss, the ladders, the back row, the screens' depths).

`Cue` (`FCueState`), the Phrase's answer Cue: `Cue` (`FAnswerCue`: `Focus`, one of `Open`, `Cross`, `Halo`, `Relay`, `Blade`, `Iris`; `Motif`, the LED wall's graphic, one of `Wipe`, `Diamond`, `Ripple`, `Wave`, `Diagonals`, `Box`; `BackdropLevel`, 0 to 1; `Laser`, one of `Sheet`, `Split`, `Off`, `Orbit`; `Gel`, a colour), `Level`, how far it has taken over, 0 to 1, and `Beat`, the beats since it began, −8 to 8. The heads a Cue takes go dark and move onto their marks over the eight beats before it, by `Beat`; a `Level` programmed without a `Beat` has no beat to be marked for, so its heads move with the level, in the light.

An `Act` programmed without a `Beat` plays on and crosses into no other; with a `Beat` it crosses into the next over its last bar, as the Score's own does.

`Screens` (`FScreenState`): `Look`, one of `Corona`, `Horizon`, `Rings`, `Chevron`, `AmberStripes`, `MagentaStripes`; `Motif`; `MotifLevel`, 0 to 1; `BackdropLevel`, 0 to 1; `WallLevel`, the LED walls' master level, 0 to 1 of their panels' rated white (every LED surface at once; the show runs at 0.035, 175 nits).

`Effects` (`FEffectsState`): `Flames`, `Sparks` and `Jets`, each an effect cue (`FEffectCue`: `bIsRunning`; `StartSeconds`, `DurationSeconds` and `Elapsed`, each 0 to 90 seconds); `FlameLevel`, the fireballs' brightness, 0 to 1, which lights the stage; `JetMask`, which CO2 jets blast, bit j for jet j, 0 to 63 (0 to 2 on the audience's left from the centre out, 3 to 5 on the right). To fire an effect, program its `StartSeconds` (and its `DurationSeconds` where playback's does not suit): from then on its `Elapsed` and `bIsRunning` follow the show time, unless they are programmed too.

`bAreBafflesFlownIn`: whether the three baffles close the space over the rig. They are lowered and raised at a hoist's speed, 6 s either way ([SetTrusses](#settrusses)).

```json
{ "Command": { "Clock": { "Act": { "Act": 4 } }, "Palette": { "Primary": { "Primary": { "R": 1, "G": 0.1, "B": 0.05, "A": 1 } } }, "Effects": { "Flames": { "StartSeconds": { "StartSeconds": 61.25 }, "DurationSeconds": { "DurationSeconds": 1.9 } } } } }
```

### SetFixtures

`Command`: `FPerihelionFixtures`, `{"Fixtures": [entry, …]}`. Entries apply in order; a later entry wins where two name the same Fixture. An `Index` outside its group's Fixtures is refused with the group and its size (`Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.`, `… is -1, before the first head of Apron, …`), and an `Index` without `Group` or `Id` counts nothing and is refused (`Command.Fixtures[1].Index counts the heads of a group, so it comes with Group.`). An entry names Fixtures by `Id`, or by `Group` and `Index`, or a whole `Group` without `Index`, and carries the `Parameters` to program:

| Entry field  | Type   | Range                                                                         |
| ------------ | ------ | ----------------------------------------------------------------------------- |
| `Id`         | int    | 0 to 497, the place in `RigLayout::Fixtures()`; wins over `Group` and `Index` |
| `Group`      | enum   | `EPerihelionFixtureGroup` (`EFixtureGroup`), below                            |
| `Index`      | int    | from 0 to the group's size less one (the table below); comes with `Group`     |
| `Parameters` | object | `FPerihelionFixtureParameters` (`FFixtureState`), below                       |

The parameters are a moving head's channels, the targets its mechanics move to: a head turns, fades, zooms and changes wheel at its personality's speeds (`FixturePersonality.h`, the Robe FORTE's class), so a programmed value moves from where the head is, and the stage draws where the head really is. A value outside the head's reach is refused by its range below; a tilt past 135° is taken and the head stops at 135°, as the real unit does.

| Parameter             | Type   | Range and unit                                                                                                                               |
| --------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `Pan`                 | number | degrees about the base's axis, −270 to 270: 0 faces the audience, positive turns toward the base's +x; 190 and −170 aim alike a turn apart   |
| `Tilt`                | number | degrees from the base's axis, 0 to 180: 0 points straight out of the base (up when upright, down when hung), 90 level; the head stops at 135 |
| `MoveSpeed`           | number | how fast pan and tilt move, 0 to 1 of the head's fastest                                                                                     |
| `Dimmer`              | number | 0 (dark) to 1                                                                                                                                |
| `Shutter`             | number | 0 (closed) to 1 (open)                                                                                                                       |
| `ShutterMode`         | enum   | `EPerihelionShutterMode`: `Steady`, `Strobe`, `RandomStrobe`, `PulseClose`, `PulseOpen`                                                      |
| `StrobeRate`          | number | flashes a second, 0 to 20                                                                                                                    |
| `Cyan`                | number | the cyan flag, 0 (out) to 1 (fully in); `Magenta` and `Yellow` alike                                                                         |
| `Color`               | colour | a desk's shorthand for the flags: linear RGB, each 0 to 1, held as the flags that make its hue and saturation; a flag set beside it wins     |
| `Cto`                 | number | the colour correction, 0 (6,700 K) to 1 (3,000 K)                                                                                            |
| `ColorWheel`          | number | slots, 0 (open) to 5: red, blue, light red, green, deep blue; a fraction splits two neighbours                                               |
| `Zoom`                | number | the beam's full angle, degrees, 5 to 55                                                                                                      |
| `FocusDistance`       | number | where the image is sharp, metres, 2 to 100                                                                                                   |
| `Iris`                | number | 0 (closed to its smallest) to 1 (open)                                                                                                       |
| `LightFrost`          | number | the 1° frost, 0 (out) to 1; `HeavyFrost`, the 5° frost, alike                                                                                |
| `RotatingGobo`        | int    | the rotating wheel's slot, 0 (open) to 6                                                                                                     |
| `RotatingGoboAngle`   | number | the gobo's index, degrees, any finite number                                                                                                 |
| `RotatingGoboSpeed`   | number | the gobo's rotation, degrees a second, −600 to 600; 0 holds the index                                                                        |
| `StaticGobo`          | number | the second wheel's slot, 0 (open) to 6, a fraction between two gobos                                                                         |
| `StaticGoboSpeed`     | number | the second wheel's own rotation, slots a second, −10 to 10                                                                                   |
| `AnimationWheel`      | number | how far the animation wheel is in the beam, 0 to 1                                                                                           |
| `AnimationWheelSpeed` | number | its rotation, degrees a second, −360 to 360                                                                                                  |
| `Prism`               | enum   | `EPerihelionPrism`: `None`, `Circular`, `Linear`                                                                                             |
| `PrismAngle`          | number | the prism's index, degrees, any finite number                                                                                                |
| `PrismSpeed`          | number | its rotation, degrees a second, −600 to 600                                                                                                  |
| `Framing`             | list   | at most 4 blades, the first the top, clockwise: each `{"Insertion": {"Insertion": 0 to 1}, "Angle": {"Angle": −30 to 30}}`                   |
| `FramingRotation`     | number | the framing module's rotation, degrees, −60 to 60                                                                                            |

The stage also draws three values of each head that its mechanics report and no command sets, which `GetState` does not answer: where the animation wheel has turned (degrees, 0 up to 360), how far the prism's arm has swung in (0 to 1; `Prism` names the prism once the arm is half in) and the strobe's clock (seconds, while the shutter strobes, else 0), which runs on while the desk holds the transport, as a real head keeps flashing, and stands in a capture's hold.

| `Group`       | Fixtures                                                                                                                                         | Ids        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| `Apron`       | 55 along the front edge of the stage                                                                                                             | 0 to 54    |
| `RearTruss`   | 65 of the rear truss                                                                                                                             | 55 to 119  |
| `Rails`       | 49 on the seven Rails, seven each                                                                                                                | 120 to 168 |
| `Ladders`     | 26 on the two side ladders                                                                                                                       | 169 to 194 |
| `BackRow`     | 29 of the back row                                                                                                                               | 195 to 223 |
| `FlownFront`  | 48 on the front bank of Flown battens                                                                                                            | 224 to 271 |
| `FlownSecond` | 32 on the second bank                                                                                                                            | 272 to 303 |
| `FlownThird`  | 48 on the third bank                                                                                                                             | 304 to 351 |
| `FlownRear`   | 32 on the rear bank, farthest out                                                                                                                | 352 to 383 |
| `GapColumns`  | 114 in the ten gap columns, column by column from the audience's left, each from the floor up (13, 12, 11, 11 and 10 a column from the wall out) | 384 to 497 |

### SetTrusses

`Command`: `FPerihelionTrusses`, `{"Rails": [entry, …], "Flown": [entry, …]}`, each entry `{"Index": i, "Parameters": {…}}`: a Rail 0 to 6 from the audience's left, a Flown batten 0 to 19 in `RigLayout::FlownBattens()` order; an index outside the range is refused. The Fixtures a truss carries move with it.

`Height` and `Tilt` are where the truss's two chain hoists take it: at most 0.467 m/s and 0.933 m/s² each (`HoistPersonality.h`, the CyberHoist II CH0500S), so a truss flown 6 m takes 13 s, and one let go of rides back into the Score at the same speed. A jump of the transport lands it there at once.

| Parameter | Type   | Range and unit                                                                                                                                                                                                                                |
| --------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Height`  | number | the centre's height above the hall floor, metres, 0 to 30                                                                                                                                                                                     |
| `Tilt`    | number | degrees about the stage plan's z axis, −45 to 45: positive raises the end on the audience's right                                                                                                                                             |
| `Travel`  | number | how far a Flown batten has come down toward the audience, 0 (flown out) to 1 (low trim); refused for a Rail, which travels nowhere (`Command.Rails[0].Parameters.Travel is a flown batten's: a rail stands on the deck and travels nowhere.`) |

### SetLasers

`Command`: `FPerihelionLasers`, `{"Lasers": [entry, …]}`. Entries apply in order; a later entry wins where two name the same projector. An entry names one projector by `Index` (plain, `{"Index": 1}`), or, where the optional `Bank` or `Gap` is set, in their place a whole `Bank`, one gap column's two projectors by `Gap`, or one bank's projectors in one gap by both; a `Gap` with a bank other than `Gaps` is refused (`Command.Lasers[1].Gap names a gap column, whose projectors are in the bank Gaps, not Upper.`). An entry that names no projector is refused, since its plain `Index` would default to projector 0 (`Command.Lasers[0] names no projector: it gives an Index, a Bank or a Gap.`), and so is an `Index` beside a `Bank` or a `Gap`, which would be passed over (`Command.Lasers[0].Index is not read beside a Bank or a Gap: the entry names its projectors by one or the other.`).

Every projector is a 30 W RGB show laser (`LaserPersonality.h`, Laserworld's PL-30.000RGB MK3) with one beam, which its scanners carry along a figure in a box the desk places in the scan field, 25° either side of the projector's axis. Scanned whole, a line is a sheet of light and a circle a tunnel; drawn as beams, a line is a fan and a circle a cone. Whatever it draws shares the one beam's light, so a single beam is the strongest and a wide sheet the faintest. The stage shows the mean of the scans, a steady figure, as an eye sees it. What lies outside the scan field is not drawn, and light that would cross the audience less than 3 m over the floor is blanked by the projector's safety zone, as a real projector's stored zones do in every mode. Light toward the camera of any View is blanked round its lens and dimmed beside it, whichever View is watched. The desk takes any look, and the stage shows what the projector would.

| Entry field  | Type   | Range                                                                                                                                                                                                                   |
| ------------ | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Index`      | int    | 0 to 25, the place in `RigLayout::LaserProjectors()`: the low pair, the wing pair, the upper pair, each left before right, then the gap columns', lower before upper; given exactly where `Bank` and `Gap` are left out |
| `Bank`       | enum   | `EPerihelionLaserBank` (`ELaserBank`): `Low` (0 and 1), `Wing` (2 and 3), `Upper` (4 and 5), `Gaps` (6 to 25)                                                                                                           |
| `Gap`        | int    | the gap column, 0 to 9 from the audience's left: its projectors are 6 + 2 `Gap` and 7 + 2 `Gap`                                                                                                                         |
| `Parameters` | object | `FPerihelionLaserParameters` (`FLaserState`), below                                                                                                                                                                     |

| Parameter | Type   | Range and unit                                                                                                                                                 |
| --------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Pattern` | enum   | the figure: `Line`, from the box's left edge to its right, or `Circle`, the ellipse that fills the box                                                         |
| `Beams`   | int    | how many separate beams the figure is drawn as, spread evenly along it, 1 to 48; 0 scans it whole                                                              |
| `Pan`     | number | where the figure's centre lies across the scan field, degrees off the projector's axis, −25 to 25: positive to the audience's right                            |
| `Tilt`    | number | where it lies up the scan field, −25 to 25: positive up                                                                                                        |
| `Width`   | number | the box's width, degrees, 0 to 50                                                                                                                              |
| `Height`  | number | the box's height, degrees, 0 to 50; it bends a line into a wave of one and a half lengths                                                                      |
| `Roll`    | number | the figure's turn about its centre, degrees: positive raises its end on the audience's right, and 90 stands a sheet upright                                    |
| `Fill`    | number | the share of the figure lit at once, 0 to 1: under 1 a lit stretch runs along it with the phase, a chase where it is drawn as beams                            |
| `Phase`   | number | the figure's movement, degrees: a turn sends a wave on by its length, a circle round once and a lit stretch once along the figure                              |
| `Color`   | colour | each channel the modulation of the red (638 nm), green (520 nm) or blue (450 nm) diode line, 0 to 1; at like power the green line looks five times the red one |
| `Level`   | number | the output, 0 to 1, scaling every line                                                                                                                         |

A look nothing sets but its colour and level is one beam along the projector's axis.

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

The stage actor's properties `Seconds`, `View` and `ControlSource` can also be read (`PUT /remote/object/property` with `READ_ACCESS`), one named at a time, and never written; they are the only properties Remote Control answers.

### GetApi

`Command`: none (`"parameters": {}`). Answers `FPerihelionApi` as `ReturnValue`, `{"Version": 2, "WebSocketMessages": ["stage.subscribe", "stage.unsubscribe"]}`:

- **`Version`**, an int from 1 (`APerihelionStage::ApiVersion`), is raised by every change a client would see, whether it adds, removes or renames: a function, a command's field, an enumerator, a range, a field of the state, a readable property, a WebSocket message or the push's form. A client calls `GetApi` before it sends anything else and goes on only where the version is the one it was built for. A spec (`Perihelion.PerihelionStage`) holds a fingerprint of all of it per version, so a change that leaves the version standing fails, naming the entry to add.
- **`WebSocketMessages`** names the stage's own messages, which `GET /remote/info` does not list beside the HTTP routes.

## State push

A WebSocket client of `127.0.0.1:30020` subscribes to the stage's state with `{"MessageName": "stage.subscribe", "Parameters": {}}` and ends it with `stage.unsubscribe`. It then receives `{"Type": "StageStateChanged", "State": {…}}` once, and again whenever the state changed from the one it was pushed last, at most ten times a second, so no client gets the same state twice; `State` has exactly the fields `GetState` answers with. The two routes take nothing else and change nothing on the stage; the stage pushes nothing to a client that did not subscribe, and a closed connection ends its subscription.

## The client

`@microeinhundert/perihelion-remote-control` ([`packages/remote-control/`](../packages/remote-control/README.md)) is the typed client of these functions, and `npm run unreal:remote -- <command>` in `apps/stage/` its command line (`-- <command> --help` lists a command's flags, one for each field above). The client checks every value against the ranges above before it sends anything and fails with `RemoteCommandInvalid` where one is outside, and it turns the guard's 403 to a command into `RemoteCommandRefused`, with the field's path from the answer's `field` key and the reason.

It asks for `GetApi` once per connection, before the first operation, and fails with `StageVersionUnsupported`, naming both versions, where the stage's is another than `STAGE_API_VERSION`, the one it was built for ([its README](../packages/remote-control/README.md#the-version-of-the-stages-api) says why no other is taken); its `api` reads the answer from a stage of any version.

Its requests carry `Content-Length`: their body is bytes of a known length, never a stream, so `fetch` sends it whole rather than chunked, which the engine's HTTP server does not read ([below](#a-session-with-the-stage)); a test holds it on a real socket.

A test of the client reads the ranges from the guard's C++ (`Source/Perihelion/Private/Stage/CommandRanges.cpp`, with the constants its headers define), the types of the commands' fields and the API's version (`Public/Perihelion*.h`), and fails where a schema of the client takes another range, a fraction for an integer field or the other way round, or where the client is built for another version; another reads the keys the guard writes into a refusal (`BodyOf` in `RemoteControlGuard.cpp`) and fails where the client's refusal has others, so the two change together.

They read the C++ itself rather than data the engine writes out (#2488): CI runs them on every pull request without the engine, so a range changed on one side alone fails there and not only in `unreal:test` on a Mac; a header they cannot read fails as `CppUnreadable` rather than passing; and generated data would add a committed build product outside `Content/` (ADR 0034). The price is that a change to the headers' form needs the parse changed with it. As the guard allows, the client reads only `Seconds`, `View` and `ControlSource` and writes no property.

## Command line

A run holds a View and moment from the start, so a capture shows the same picture every time: `-PerihelionView=<View>` (its name, or in kebab case, `in-crowd`), `-PerihelionTime=<seconds>` and `-PerihelionPaused`. A value the stage cannot read is logged (`LogPerihelionStage`) and ignored.

`-PerihelionPaused` is a capture's hold, not a desk's: it freezes the moment with every device in it (`FDesk::Freeze`), so a strobe stands at its phase at that moment and a gobo and the animation wheel at the angle they reach there, however long the engine takes to load before the frame is written; a command lands the heads as a jump to the moment would, and `SetTransport` ends the freeze.

Three captures of one frozen moment, each 30 frames after the agent capture's barrier, differ by 0.03 to 0.12/255 on average, and by 0.11 to 0.25/255 on the LED wall (Floor at 61 s, 21 December 2026), what is left being the renderer's history (temporal upscaling, MegaLights, the volumetric fog), which keeps converging over more frames.

- **Shaders.** The barrier waits for the shader compiler, the asset compiler and streaming before the frames are counted.
- **Pipeline states.** Nothing waits for them, and nothing needs to: the editor's binary, which every run of the stage uses (`-game` included), precaches none (`PipelineStateCache::IsPSOPrecachingEnabled` is false in a build with the editor), so no part waits for one before it is drawn. A run whose pipeline states were all new to the Metal driver's cache (a scene colour format no run had used) agreed with the two after it to 0.11/255 on average, and to 0.39/255 on the wall.
- **A failed material.** Captures of 21 December 2026 taken before the content was generated again with the Generator's content keys (`363818a49`) differed by 4.2/255 on the wall, since `M_LaserBeam` failed to compile in each of them (`Failed to compile Material … Default Material will be used in game`) and the laser fan crossing the wall was drawn with the engine's default material.
  - **Why it failed every run (#2437).** The material's translation was cached under a key built from its state id (then its path alone) and a hash of the expressions' includes, from which `FMaterialCachedExpressionData::Validate` had dropped the deleted `StageSpace.ush`, while the custom node's own include list still wrote the `#include`; a failed shader job is not cached, so the stale translation was compiled again, and failed, in every run. The graph-digest state id (`f8612d314`) ended the collision, and a spec builds the translator's key for that case.
  - **The setting that seemed to help.** Three runs with `r.PSOPrecache.ProxyCreationWhenPSOReady=0` that came next agreed to 0.18/255, not for the setting, which changes nothing where nothing is precached: the first of them compiled `M_LaserBeam` (43 shader jobs at the barrier and no failure), and the two after found it compiled (none).
  - **The guard.** The stage names every material it finds drawn as the default in an error and asks the run to end with 1 (`Perihelion::MaterialFallbacks`, once a second wherever the world renders): a material whose compile finished with errors. The errors reach the run's result file (`errors_by_category`, `LogPerihelionStage`), which `unreal:capture` fails on; a deliberate break that counted every compiled material as failed named all 39 materials Floor draws at 61 s, and its result file held 39 errors with the reason `exit_request`. A material missing a usage flag is not covered: in a `-game` run the engine draws the default material for that use too (`UMaterial::SetMaterialUsage` logs `Material … missing usage flag …! Default Material will be used in game.`), but which use a component needs is the engine's to know, so only that log line tells it.

## A session with the stage

Real requests and answers, sent from Node to a game started with `-game -RCWebControlEnable -PerihelionView=Floor -PerihelionTime=2.8` (Unreal 5.9.0, 21 December 2026), in the order below, in one run, except for `SetLasers`: its command changed with version 2 of the API, so its request and answer are from a second run, of a version 2 stage held at the same View and moment (22 December 2026): a `-game -RCWebControlEnable -AgentMode` run by a direct engine command, with the scripts' `-notraceserver`, `-culture=en` and switches that send nothing to the internet.

Every call is a `PUT /remote/object/call` with the stage's `objectPath` and `"generateTransaction": false`, shown here by its function and parameters; `PerihelionStage` stands for `/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage`. The answers are pasted as the stage sent them, with their whitespace taken out.

`GET /remote/info` answers 200 with the HTTP routes (`/remote/object/call`, `/remote/object/property`, `/remote/batch`, the preset routes and others, 36 in all; the guard refuses all but the first two) and `"ActivePreset": {"Name": "None", "ID": "", "Path": "None"}`. It lists the HTTP routes only, not the WebSocket messages `stage.subscribe` and `stage.unsubscribe`.

`GetState`, a third of a second after the start:

```json
{
  "ReturnValue": {
    "Seconds": 3.0712031155824659,
    "bIsPlaying": true,
    "Rate": 1,
    "Tempo": 128,
    "Beat": 6.551899979909261,
    "Act": 0,
    "View": "Floor",
    "Yaw": 0,
    "Pitch": 0,
    "Zoom": 1,
    "ControlSource": "Playback",
    "ShowSource": "Playback",
    "FixturesSource": "Playback",
    "TrussesSource": "Playback",
    "LasersSource": "Playback"
  }
}
```

Then every function in turn, each with its answer:

```json
SetTransport {"Command": {"Seconds": 16.25, "bIsPlaying": false, "Rate": 1}}
→ 200 {"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}}
SetView {"Command": {"View": "Crane", "Yaw": 0, "Pitch": 0, "Zoom": 1.5}}
→ 200 {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}
SetShow {"Command": {"Clock": {"Act": {"Act": 4}}, "Palette": {"Primary": {"Primary": {"R": 1, "G": 0.1, "B": 0.05, "A": 1}}}}}
→ 200 {"Command":{"Clock":{"Seconds":{},"Tempo":{},"Beat":{},"Pulse":{},"Bar":{},"Phrase":{},"PhraseBeat":{},"Act":{"Act":4}},"Palette":{"Primary":{"Primary":{"R":1,"G":0.1,"B":0.05,"A":1}},"Secondary":{}},"Cue":{"Cue":{"Focus":{},"Motif":{},"BackdropLevel":{},"Laser":{},"Gel":{}},"Level":{},"Beat":{}},"Screens":{"Look":{},"Motif":{},"MotifLevel":{},"BackdropLevel":{},"WallLevel":{}},"Effects":{"Flames":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"Sparks":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"FlameLevel":{},"Jets":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"JetMask":{}},"bAreBafflesFlownIn":{}}}
SetFixtures {"Command": {"Fixtures": [{"Group": {"Group": "Rails"}, "Index": {"Index": 3}, "Parameters": {"Pan": {"Pan": 30}, "Tilt": {"Tilt": 45}, "Dimmer": {"Dimmer": 1}}}]}}
→ 200 {"Command":{"Fixtures":[{"Id":{},"Group":{"Group":"Rails"},"Index":{"Index":3},"Parameters":{"Pan":{"Pan":30},"Tilt":{"Tilt":45},"MoveSpeed":{},"Dimmer":{"Dimmer":1},"Shutter":{},"ShutterMode":{},"StrobeRate":{},"Cyan":{},"Magenta":{},"Yellow":{},"Color":{},"Cto":{},"ColorWheel":{},"Zoom":{},"FocusDistance":{},"Iris":{},"LightFrost":{},"HeavyFrost":{},"RotatingGobo":{},"RotatingGoboAngle":{},"RotatingGoboSpeed":{},"StaticGobo":{},"StaticGoboSpeed":{},"AnimationWheel":{},"AnimationWheelSpeed":{},"Prism":{},"PrismAngle":{},"PrismSpeed":{},"Framing":[],"FramingRotation":{}}}]}}
SetTrusses {"Command": {"Rails": [{"Index": 3, "Parameters": {"Height": {"Height": 12}, "Tilt": {"Tilt": 10}}}], "Flown": []}}
→ 200 {"Command":{"Rails":[{"Index":3,"Parameters":{"Height":{"Height":12},"Tilt":{"Tilt":10},"Travel":{}}}],"Flown":[]}}
SetLasers {"Command": {"Lasers": [{"Index": 1, "Parameters": {"Pattern": {"Pattern": "Circle"}, "Level": {"Level": 0.5}}}]}}
→ 200 {"Command":{"Lasers":[{"Index":1,"Bank":{},"Gap":{},"Parameters":{"Pattern":{"Pattern":"Circle"},"Beams":{},"Pan":{},"Tilt":{},"Width":{},"Height":{},"Roll":{},"Fill":{},"Phase":{},"Color":{},"Level":{"Level":0.5}}}]}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":16.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":34.666666666666664,"Act":4,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Programmer","ShowSource":"Programmer","FixturesSource":"Programmer","TrussesSource":"Programmer","LasersSource":"Programmer"}}
Release {"Command": {"Channels": ["Fixtures"]}}
→ 200 {"Command":{"Channels":["Fixtures"]}}
NextAct {"Command": {}}
→ 200 {"Command":{}}
Release {"Command": {}}
→ 200 {"Command":{"Channels":[]}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":31.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":66.666666666666671,"Act":2,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback"}}
```

Each answer echoes the whole `Command`, every optional either `{}` or holding what the stage took. Reading `Seconds` (`PUT /remote/object/property`, `"access": "READ_ACCESS"`) then answered 200 `{"Seconds":31.25}`.

What is refused, in the same run, each with 403 unless marked; a refused value names its field twice, in the sentence and as `field`, and a refused function, property write or route concerns the request as a whole:

```json
SetFixtures {"Command": {"Fixtures": [{}, {}, {}, {"Parameters": {"Pan": {"Pan": 400}}}]}}
→ {"errorMessage":"Command.Fixtures[3].Parameters.Pan is 400, outside -270 to 270.","field":"Command.Fixtures[3].Parameters.Pan"}
SetFixtures {"Command": {"Fixtures": [{"Parameters": {"Dimmer": 1}}]}}
→ {"errorMessage":"Command.Fixtures[0].Parameters.Dimmer is optional, so it is {} or {\"Dimmer\": <value>}; a bare value is not read.","field":"Command.Fixtures[0].Parameters.Dimmer"}
SetView {"Command": {"View": "Crane", "Zoom": 0.5}}
→ {"errorMessage":"Command.Zoom is 0.5, outside 1 to 7.","field":"Command.Zoom"}
SetTransport {"Command": {"Seconds": 1e999}}
→ {"errorMessage":"Command.Seconds is not a finite number.","field":"Command.Seconds"}
K2_DestroyActor {} (and SetActorHiddenInGame, SetActorTickEnabled, each named in its answer), on the stage actor
→ {"errorMessage":"K2_DestroyActor on /Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage is not a function of the stage actor; only the stage actor's own functions are called."}
ExecuteConsoleCommand {"Command": "stat fps"} on /Script/Engine.Default__KismetSystemLibrary
→ {"errorMessage":"ExecuteConsoleCommand on /Script/Engine.Default__KismetSystemLibrary is not a function of the stage actor; only the stage actor's own functions are called."}
PUT /remote/object/property {"propertyName": "bHidden", "access": "WRITE_ACCESS", "propertyValue": {"bHidden": true}, …}
→ {"errorMessage":"A property is only read through Remote Control: the stage is driven by its functions."}
PUT /remote/batch {"Requests": []}
→ {"errorMessage":"/remote/batch is not served: the stage answers /remote/info, /remote/object/call and reads of /remote/object/property."}
OPTIONS /remote/object/call, Origin: https://example.com → 401
→ {"errorMessage":"Client origin https://example.com does not respect the allowed origin set in Remote Control Settings."}
GetState, Origin: https://example.com → 401, the same answer
```

The CORS preflight from the Director's own origin, `http://127.0.0.1:5173`, answers 200 with `Access-Control-Allow-Origin: http://127.0.0.1:5173`. The stage answered `GetState` after all of it, as before it: nothing was destroyed, hidden or stopped.

The WebSocket, in the same run, in order: the client sent `stage.subscribe`; 0.3 s later an `http` message with `SetTransport` (46.25 s, playing), 0.1 s later one with `SetView` at zoom 0.5, and 0.1 s later an `object.call` message with `K2_DestroyActor`; then, 1.5 s later, `stage.unsubscribe`. It received, in order, the first six messages:

```json
{"Type":"StageStateChanged","State":{"Seconds":31.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":66.666666666666671,"Act":2,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback"}}
{"Type":"StageStateChanged","State":{"Seconds":31.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":66.666666666666671,"Act":2,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback"}}
{"RequestId":1,"ResponseCode":200,"ResponseBody":{"Command":{"Seconds":46.25,"bIsPlaying":true,"Rate":1}}}
{"Type":"StageStateChanged","State":{"Seconds":46.321419253945351,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":98.819027741750077,"Act":3,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback"}}
{"RequestId":2,"ResponseCode":403,"ResponseBody":{"errorMessage":"Command.Zoom is 0.5, outside 1 to 7.","field":"Command.Zoom"}}
{"Type":"StageStateChanged","State":{"Seconds":46.439281839877367,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":99.070467925071711,"Act":3,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback"}}
```

The first push came 0.15 s after `stage.subscribe`. The stage of that day pushed it a second time 0.07 s later, though nothing had changed, which it no longer does (#2484): the [second session](#a-second-session) receives one. The `object.call` message is unbound and went unanswered. Fifteen pushes in all followed the `SetTransport`, about nine a second (`Seconds` from 46.32 to 47.89), until `stage.unsubscribe`, and none after it.

Last, in the same run, the stage actor's state was read, then reads of anything else were tried (each `PUT /remote/object/property` with `"access": "READ_ACCESS"`), then an `Index` at and past its group's last head:

```json
READ PerihelionStage "Seconds"        → 200 {"Seconds":48.953146211802959}
READ PerihelionStage "View"           → 200 {"View":"Crane"}
READ PerihelionStage "ControlSource"  → 200 {"ControlSource":"Playback"}
READ PerihelionStage "bHidden"        → 403 {"errorMessage":"bHidden of /Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage is not the stage's state: only the stage actor's Seconds, View and ControlSource are read."}
READ PerihelionStage "RootComponent"  → 403 {"errorMessage":"RootComponent of /Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage is not the stage's state: only the stage actor's Seconds, View and ControlSource are read."}
READ PerihelionStage ""               → 403 {"errorMessage":"Every property of /Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage is not the stage's state: only the stage actor's Seconds, View and ControlSource are read."}
READ /Script/Engine.Default__KismetSystemLibrary "Seconds"
→ 403 {"errorMessage":"Seconds of /Script/Engine.Default__KismetSystemLibrary is not the stage's state: only the stage actor's Seconds, View and ControlSource are read."}
READ /Game/Maps/Stage.Stage:PersistentLevel.WorldSettings "KillZ"
→ 403 {"errorMessage":"KillZ of /Game/Maps/Stage.Stage:PersistentLevel.WorldSettings is not the stage's state: only the stage actor's Seconds, View and ControlSource are read."}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Ladders"},"Index":{"Index":25},"Parameters":{"Dimmer":{"Dimmer":1}}}]}}  → 200, the last of the Ladders' 26
SetFixtures {"Command":{"Fixtures":[{"Id":{"Id":3}},{"Group":{"Group":"Apron"},"Index":{"Index":55},"Parameters":{"Dimmer":{"Dimmer":1}}}]}}
→ 403 {"errorMessage":"Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.","field":"Command.Fixtures[1].Index"}
```

### A second session

Real requests and answers, sent from Node, from a request written by hand on a socket and from a headless Chromium to a game started the same way (Unreal 5.9.0, 22 December 2026), in the order below, in one run, except for `GetApi`: that run's stage spoke version 1, and the answer below is a version 2 stage's, from the run that gave `SetLasers` above. `GetApi`, then a refused `SetView` from the Director's origin, without an origin and from another:

```json
GetApi {}
→ 200 {"ReturnValue":{"Version":2,"WebSocketMessages":["stage.subscribe","stage.unsubscribe"]}}
SetView {"Command": {"View": "Crane", "Zoom": 0.5}}, Origin: http://127.0.0.1:5173
→ 403 {"errorMessage":"Command.Zoom is 0.5, outside 1 to 7.","field":"Command.Zoom"}
SetView {"Command": {"View": "Crane", "Zoom": 0.5}}, no origin
→ 403, the same answer
SetView {"Command": {"View": "Crane", "Zoom": 0.5}}, Origin: https://example.com
→ 401 {"errorMessage":"Client origin https://example.com does not respect the allowed origin set in Remote Control Settings."}
```

Each of the three carried the engine's CORS headers, the 401 the engine's own and the two 403s the guard's:

```text
Access-Control-Allow-Origin: http://127.0.0.1:5173
Access-Control-Allow-Methods: PUT, POST, GET, OPTIONS
Access-Control-Allow-Headers: Origin, X-Requested-With, Content-Type, Accept
Access-Control-Max-Age: 600
```

A browser enforces them: from a page served on `http://127.0.0.1:5173`, `fetch` of that `SetView` read status 403 and `field` `"Command.Zoom"`; from a page on `http://127.0.0.1:5174`, the same `fetch` failed with `TypeError: Failed to fetch` and the page read nothing, since the answer names another origin.

A `PUT` without `Content-Length`, written by hand, is refused before Remote Control sees it, and the server closes the connection:

```text
PUT /remote/object/call, Transfer-Encoding: chunked, the GetApi call
→ HTTP/1.1 411 {"errorCode": "errors.com.epicgames.httpserver.missing_content_length_header", "errorMessage": ""}
PUT /remote/object/call, neither Content-Length nor Transfer-Encoding
→ HTTP/1.1 411, the same answer
PUT /remote/object/call, Content-Length: 139 (the GetApi call)
→ HTTP/1.1 200
```

The WebSocket, in the same run, in order: with the transport held at 16.25 s, the client sent `stage.subscribe`; 2 s later an `http` message with `SetTransport` (46.25 s, playing), 0.1 s later one with `SetView` at zoom 0.5, 0.1 s later an `object.call` message with `K2_DestroyActor`, and 1.5 s later `stage.unsubscribe`. It received one push 0.06 s after `stage.subscribe` and nothing more while the state stood:

```json
{
  "Type": "StageStateChanged",
  "State": {
    "Seconds": 16.25,
    "bIsPlaying": false,
    "Rate": 1,
    "Tempo": 128,
    "Beat": 34.666666666666664,
    "Act": 1,
    "View": "Floor",
    "Yaw": 0,
    "Pitch": 0,
    "Zoom": 1,
    "ControlSource": "Playback",
    "ShowSource": "Playback",
    "FixturesSource": "Playback",
    "TrussesSource": "Playback",
    "LasersSource": "Playback"
  }
}
```

Then the answers `{"RequestId":1,"ResponseCode":200,…}` and `{"RequestId":2,"ResponseCode":403,"ResponseBody":{"errorMessage":"Command.Zoom is 0.5, outside 1 to 7.","field":"Command.Zoom"}}`, no answer to `object.call`, and fourteen pushes, about eight a second (`Seconds` from 46.32 to 47.90), each a state the last did not have, until `stage.unsubscribe`, and none after it.

The run listened on `127.0.0.1:30010` and `127.0.0.1:30020`, and on the trace control port on every interface (ADR 0037), and on nothing else (`lsof -nP -iTCP -sTCP:LISTEN`).
