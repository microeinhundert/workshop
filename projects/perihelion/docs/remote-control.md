# The stage's Remote Control API

The Director (the part of the Launcher that plays a Show) drives the Stage over Unreal's Remote Control API: it calls the functions of one actor, the stage actor, each with one struct in a lighting desk's vocabulary.

**How to use the API** (what each function, field, range, unit and answer is, and how to program the lights with them) is in the project's docs: the guides of [`apps/docs/content/docs/(guides)/`](<../apps/docs/content/docs/(guides)/index.mdx>) and the API reference the docs app generates from the client's schemas, served at `/perihelion/` ([`apps/docs/`](../apps/docs/README.md)). `npm run unreal:remote -- <command> --help` lists the same ranges in a shell.

This page is for who changes the stage: what the guard lets through and why the requests have their form, what the stage does with a command beyond its fields, how the command line places a capture, and the sessions recorded with a running stage, which the client's tests and the docs' examples are checked against.

## Where it listens

The game serves Remote Control only on the loopback address (ADR 0037), started by `-RCWebControlEnable` (`npm run unreal:game` passes it):

- HTTP on `127.0.0.1:30010`: `PUT /remote/object/call` calls a function, `GET /remote/info` lists the routes.
- WebSocket on `127.0.0.1:30020`: the same calls as messages (`{"MessageName": "http", "Parameters": {"RequestId": 1, "URL": "/remote/object/call", "Verb": "PUT", "Body": {…}}}`, answered with `{"RequestId": 1, "ResponseCode": 200, "ResponseBody": {…}}`), and the stage's own state push ([below](#state-push)).

What reaches the stage (ADR 0037):

- **Routes.** `GET /remote/info`, `PUT /remote/object/call` on the stage actor's own functions, and reads of the stage actor's state (`PUT /remote/object/property` with `READ_ACCESS` and one of `Seconds`, `View` and `ControlSource` as `propertyName`). Every other route (`/remote/batch`, the presets, `/remote/object/describe`, the search) answers 403, and so do a property write and a read of any other property or object.
- **Functions.** `Config/DefaultRemoteControl.ini` names them one by one; an inherited function (`K2_DestroyActor`, `SetActorHiddenInGame`, `SetActorTickEnabled`) or a function of any other object answers 403. Console commands and Python stay off.
- **Values.** A command with a field its struct does not have, an optional field or a channel as a bare value, a value of the wrong kind, an enumerator its enum does not name, a fraction for a whole number, a number that is not finite or one outside its field's range answers 403 with Remote Control's own `{"errorMessage": "<why>"}`, which starts with the field's path, and the path again as `field`, so a client need not read it out of the sentence: `{"errorMessage": "Command.Fixtures[3].Parameters.Pan is 400, outside -270 to 270.", "field": "Command.Fixtures[3].Parameters.Pan"}`. Nothing of a refused command is taken. No value is clamped: a value is in its range or refused; the moment (`SetTransport`'s `Seconds`), the watcher's turn (`SetView`'s `Yaw`) and the lasers' phases take any finite number and are wrapped into a loop or a circle.
  - **The field.** It is the path the stage reads: each name as the struct declares it, whatever case the request wrote (`Pan` for a request's `pan`), a colour's channel in capitals (`Command.Palette.Primary.R`), the preset it follows as `Command.Palette.Primary.Preset`, and a name the struct does not have as the request wrote it (`Command.Fixtures[0].Parameters.spin`). A parameter the function does not take is its own field (`Command is no parameter of GetState.`), and a `SetLasers` entry that names no projector is the entry (`Command.Lasers[1]`).
  - **No field.** A refused route, property request or function, and a body or `parameters` that is not an object, concern the request as a whole: their answer holds `errorMessage` alone.
- **Browsers.** A request from a browser passes only from the Director's page, `http://127.0.0.1:5173` (`AllowedOrigin`); any other page's request and CORS preflight answer 401, so a website open in the browser cannot drive the stage. A request without an origin (curl, Node) passes. The guard's 403 carries the CORS headers the engine's own answers carry (`Access-Control-Allow-Origin: http://127.0.0.1:5173`, `-Allow-Methods`, `-Allow-Headers` and `-Max-Age`), so the Director's page reads a refusal's `field`; it carries them to a request without an origin too, as the engine's answers do, and never to another origin's, which the engine refuses before the guard.
- **Bodies.** A `PUT` carries `Content-Length`: the engine's HTTP server reads no chunked body, and answers a `PUT` without the header 411 (`errors.com.epicgames.httpserver.missing_content_length_header`) before Remote Control or the guard sees it, then closes the connection ([the second session](#a-second-session)). A browser's `fetch` and Node's set the header for a body of known length, which is how the client sends every request.
- **WebSocket.** Only the `http` message (which passes the same guard), `batch`, `compression.change` and the stage's `stage.subscribe`, `stage.unsubscribe` and `stage.setScreenDrawings` ([below](#setscreendrawings-and-removescreendrawings)); the messages that reach objects past the guard (`object.call`, `preset.property.modify`, the presets' and actors' subscriptions, the transactions) are unbound.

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

`APerihelionStage::ObjectPath()` holds the path; the actor's name is `PerihelionStage`. A field left out of a command takes its default, and for the programmer's commands (`SetShow`, `SetFixtures`, `SetTrusses`, `SetLasers`, `SetStrobes`, `SetPixelLines`) a field left out is not programmed at all; a use of [`SetScreens`](#setscreens-setscreenpresets-and-removescreenpresets) is taken whole, with its defaults. A value outside its range is refused with the whole command ([above](#where-it-listens)). A command answers with the `Command` it read, which shows what the stage took, but for `SetScreenDrawings`, whose files do not come back; `GetState` answers `{"ReturnValue": {…}}`.

### Optional fields

Every field of the programmer's commands is optional (a `TOptional` in C++, but for the [channels](#channels) of a head, a laser and a layer of the screens, and a use's own fields), and Remote Control reads an optional only as an object that repeats the field's name: `{"Intensity": {"Intensity": 1}}` programs a strobe's intensity, `{"Intensity": {}}` or no `Intensity` leaves it out. A bare value (`{"Intensity": 1}`), which Remote Control itself would drop without a word, answers 403 naming the field (`Command.Strobes[0].Parameters.Intensity is optional, so it is {} or {"Intensity": <value>}; a bare value is not read.`). The engine's 5.9 source decides this form:
`FStructDeserializer::Deserialize` (`Engine/Source/Runtime/Serialization/Private/StructDeserializer.cpp`) reads a bare value as a scalar (lines 299 to 315) and hands it, with the optional as its property, to the backend's `ReadProperty`: Remote Control's `FRCJsonStructDeserializerBackend::ReadProperty` (`Plugins/VirtualProduction/RemoteControl/Source/WebRemoteControl/Private/Serialization/RCJsonStructDeserializerBackend.cpp`, line 141), which passes what it does not handle to the JSON backend's (line 203, `Backends/JsonStructDeserializerBackend.cpp`). Neither has a case for an optional, so the read fails, is logged only at the `Verbose` level (line 313) and the value is dropped silently.

An object opens the optional (lines 436 to 441, which mark it unset) and reads its one value into it whatever that value is named (lines 288 to 298), so the guard holds the strictest reading of the one form the engine takes and refuses any other inner name (`Command.Strobes[0].Parameters.Intensity is optional, so it is {} or {"Intensity": <value>}, not {"Value": ...}.`); the case of the name is free.

A request preprocessor sees the request as `const`, so no stage code can rewrite a bare value before Remote Control reads it. The `bIsPlaying` of `SetTransport`, the fields of `SetView` and `Release`, the entries' `Index` of `SetTrusses` and `SetLasers`, and the groups of fields (`Clock`, `Palette`, `Cue`, `Screens`, `Effects`, `Parameters`) are plain.

### Channels

A channel of a head, a laser or a layer of the screens that takes a number or a colour is a struct (`FPerihelionNumbers`, `FPerihelionCounts`, `FPerihelionColors`), which a request writes plain: `{"Dimmer": {"Values": [0.5]}}` is one value for all the entry names, more values are a [spread](#selections-and-spreads), and `Phaser` and `Swing` are [phasers](#phasers). A struct and no `TOptional` of a union, since the engine reads neither a bare number for a struct nor a union, and one form for a value and for a list of them leaves one thing to learn. One without `Values`, `Phaser` and `Swing` is not programmed. `Values` beside a `Phaser` are refused, naming the `Phaser`, since each would say what the channel shows.

The channels that take a word (`ShutterMode`, `Prism`, `Pattern`) stay optionals of one value, and so does everything of the strobes, the pixel lines, the trusses and the show: a strobe and a pixel line have chases of their own.

## How the programmer lies over playback

The programmer lays itself over the show model in two steps. The show's state (`SetShow`) goes over the Score's state first, and playback builds the rig's frame from the state as programmed: a programmed act plays that act's Looks, a programmed beat moves every chase and truss, a programmed palette colours every Fixture. The rig's values (`SetTrusses`, `SetFixtures`, `SetLasers`, `SetStrobes`, `SetPixelLines`) then go over that frame: a Fixture on a programmed Rail or Flown batten hangs and aims from the truss as programmed, and a programmed laser projector's beams follow its programmed look.

The programmer keeps what was asked, a preset's name, a place in a spread or a phaser, and never the number it came to: `HeldHead.h` and `HeldLaser.h` hold a line for each channel of each head and projector, and every frame evaluates them with that frame's presets and beat (`DeskMoment.h`). So a line changes with what it refers to, and a frame is a pure function of the lines and the moment. The last command that names a channel of a head replaces its line.

One channel that no command named may stay behind playback: the rotating gobo wheel of a head whose light is held (`Dimmer`, `Shutter`, `ShutterMode` or `StrobeRate`). The show changes that wheel under its own dark cues, and under a held light the slots between would pass through the beam as dark frames. So the wheel waits at the slot the show had in it when the light was first held, and the head shows that slot as the show would, its turn, gain and least zoom with it and the show's prism out (`HeldHead.h`, `Score/Wheels.h`), until `RotatingGobo` is programmed or the Fixtures are released. No other wheel waits: the show never turns the colour wheel or the static gobos, and its prism swings in on an arm that takes no light.

Every command struct mirrors a type of the show model (`Source/Perihelion/Public/ShowFrame.h`) field for field, by the same names: `FPerihelionShowParameters` mirrors `FShowState`, `FPerihelionFixtureParameters` `FFixtureState`, `FPerihelionTrussParameters` `FTrussState`, `FPerihelionLaserParameters` `FLaserState`, `FPerihelionStrobeParameters` `FStrobeState` and `FPerihelionPixelLineParameters` `FPixelTubeState`, and each enum the model's of the same name. The build fails when the two part (`Source/Perihelion/Private/Stage/Mirrors.cpp`).

## What the stage does with a command

What each function takes is the docs' API reference. This is what a change to the stage has to keep beyond it.

### SetTransport

Without `Seconds` the transport stays where it is, in the Opening or in the Show, and without `Rate` it keeps its rate, so a hold and a resume name neither. A pause that arrives after the hand-over to the Show therefore pauses the Show where it stands. `Seconds` with any value, 0 and 90 included, is a jump into the Show and ends an Opening. `bIsPlaying` left out is `true`.

Held (`bIsPlaying` false, or a `Rate` of 0), the show stands at its moment while the rig's devices run on in real time, as a real rig keeps strobing and spinning with its timecode stopped: a head finishes its move and keeps flashing, a gobo keeps turning, a flame burns out; a laser's figure stands, since the eye sees the mean of its scans. A capture's hold (`-PerihelionPaused`, [below](#command-line)) is another state, which no command enters: there every device stands with the moment, so a capture of one moment is the same picture every time; `SetTransport` ends it.

### SetColorPresets and RemoveColorPresets

A colour of a command is either its channels or the name of a colour preset it follows (`{"Preset": "House red"}`). The Desk holds the presets (`ColorPresets.h`) and looks a name up in every frame, never once at the command, so a preset stored again changes everything that follows it from the next frame on.

- **Names.** `Key` and `Accent` are the palette's `Primary` and `Secondary` as the show has them in that frame, programmed or played, so they are neither stored nor removed (`Command.Presets[0].Name`, `Command.Names[0]`). Within the palette itself the two mean playback's own colours, since a palette that followed itself would have none.
- **The show's own colours beside the two.** A programmed `Primary` or `Secondary` recolours what playback takes from the palette, and these it does not (`ScoreColors.h`, `Score.cpp`):
  - the violet of the rails' centre washes in acts 0 and 1 and of the flown washes in act 4;
  - the green (act 0), red (act 2) and orange (the other acts) of the lasers of the low pair and the gap columns;
  - each cue's gel, of which the heads on stage take 83 % and the flown ones 55 % at the cue's height, and the lasers all of it but for the gap columns', which take the accent.

  A command recolours them where they are: `Color` in `SetFixtures` and `SetLasers`, `Cue.Cue.Gel` in `SetShow`.

- **A name nobody stored** is refused with the whole command, naming the field, in a colour and in `RemoveColorPresets`. So is a preset past the 64th.
- **A preset removed** leaves what followed it with the colour it had last, as a value of its own, so removing one changes nothing on the stage. A preset stored later under the same name is a new one, which nothing follows until a command says so.
- **No channel holds them.** `Release` lets go of the colours that follow a preset and leaves the preset. The presets end with the run: the stage keeps them in no file.
- **A preset holds channels only**, never the name of another preset, so no ring of names can form.
- **A head's flags.** A programmed colour of a head is turned into its `Cyan`, `Magenta` and `Yellow` flags in the frame it is asked for. A command that sets the colour takes the place of flags programmed before; a flag set in the same command or a later one wins over the colour's.

### Selections and spreads

An entry of `SetFixtures` and `SetLasers` names heads or projectors, and its `Selection` says which of them take part and in which places. Without one, each has a place of its own.

- **One order.** `RigOrder.h` puts each group and each bank in one fixed order, taken from the rig's layout: line after line from the audience's left, and within a line from the audience's left or from the floor up. A line is a rail, a Flown batten, a side ladder or a gap column; the apron, the rear truss, the back row and each pair of the stage's lasers are one line. `Index` counts along the same order. A `Gap` alone is one line, and an entry with an `Id` or an `Index` names one head.
- **What is counted.** `Order` `Heads` gives each its own place, `Lines` one place to a whole line, and `Cells` the same place to the first of every line, to the second, and so on.
- **The rules** apply in one order, each to what the one before left: `Offset` and `Every` pick, `Blocks` let neighbours share a place, `Wings` cut the places into parts of which every second runs backwards, and `Groups` start the places again after so many. On a row of ten (`-` is not picked):

  | Rules                                        | Places                | Of  |
  | -------------------------------------------- | --------------------- | --- |
  | none                                         | `0 1 2 3 4 5 6 7 8 9` | 10  |
  | `Every` 2                                    | `0 - 1 - 2 - 3 - 4 -` | 5   |
  | `Every` 2, `Offset` 1                        | `- 0 - 1 - 2 - 3 - 4` | 5   |
  | `Every` 3                                    | `0 - - 1 - - 2 - - 3` | 4   |
  | `Blocks` 3                                   | `0 0 0 1 1 1 2 2 2 3` | 4   |
  | `Wings` 2                                    | `0 1 2 3 4 4 3 2 1 0` | 5   |
  | `Wings` 3                                    | `0 1 2 3 3 2 1 0 0 1` | 4   |
  | `Groups` 2                                   | `0 1 0 1 0 1 0 1 0 1` | 2   |
  | `Blocks` 2, `Wings` 2                        | `0 0 1 1 2 2 1 1 0 0` | 3   |
  | `Wings` 2, `Groups` 3                        | `0 1 2 0 1 1 0 2 1 0` | 3   |
  | `Every` 2, `Blocks` 2, `Wings` 2, `Groups` 2 | `0 - 0 - 1 - 1 - 0 -` | 2   |

- **An odd row under two wings** gives its middle head the last place alone, so it takes the last value.
- **Mirrored aim.** `bIsPanMirrored` negates the pan, its values and its swing, in the wings that run backwards. `bIsTiltMirrored` does the same with a projector's tilt, and with a head's swing alone: a head's tilt counts from its own axis, so its values are alike on both sides.
- **A spread** gives the first place the first value and the last place the last, both ends included, and blends those between evenly; a colour blends in each of its channels as they are stored, after its presets are looked up. With `bIsStepped` the places are shared out among the values in order, `Place × Values / Places` rounded down. A channel of whole numbers is always stepped. Where all have one place, they take the first value.
- **A rule that leaves nobody** is refused, naming `Selection.Offset`.

### Phasers

- **The clock.** A phaser takes the beat of the show, programmed or played, and nothing else, so a jump lands it where playing there would have, a pause holds it and the rate scales it. It has no start of its own: two phasers of the same `Beats` sent at different moments run together. There are no speed masters.
- **The steps.** A pass is shared out among the steps by their `Width`. For the first `Transition` of its share a step goes over from the one before, and then holds. A step that gives no `Value` stands at 0, so it is refused where the channel's range leaves 0 out (a zoom of 5 to 55 degrees), as a `Value` of 0 is.
- **The phases** are degrees behind the clock. Two are spread over the places with both ends included, but for a spread of whole passes, which leaves the last out, since it would run with the first: `[0, 360]` on ten places is 0, 36, … 324.
- **The Swing** is a phaser whose steps are added: to the `Values` or the `Phaser` beside it, or, where the command gives neither, to what the channel had, and to playback where nothing was programmed. A command that sets the channel without a `Swing` ends the one it had. The sum is held within the channel's range, the one place where the desk clamps, since no command can be refused for what playback adds to it.
- **The mechanics** come after: a phaser moves a head's targets, and the head follows at its own speeds.
- **The limit on flicker** comes last and takes a phaser as it takes any flash: it plays what it allows and leaves out the rest, and the answer's `FlashForecast` says so. No phaser is refused for its speed.

### SetShow

- **The screens' colours.** `Screens.Primary` and `Screens.Secondary` colour the LED wall, the light it throws on the smoke and the confetti, the pixel lines that show its picture and the picture on the crowd's phones. Left out, they are the palette's. The ribbons, the canopy, the LED strips and the props' markers stay on the palette.
- **The kick.** `Pulse` rises to 1 within a sixth of each beat and falls until the next.
- **The Cue.** Its heads go dark and move onto their marks over the eight beats before it, by the Cue's `Beat`; a `Level` programmed without a `Beat` has no beat to be marked for, so its heads move with the level, in the light.
- **The Act.** Programmed without a `Beat` it plays on and crosses into no other; with one it crosses into the next over its last bar, as the Score's own does.
- **The screens.** `WallLevel` is a share of the panels' rated white; the show's 0.12 is 600 nits.
- **The effects.** From a programmed `StartSeconds` on, an effect's `Elapsed` and `bIsRunning` follow the show time, unless they are programmed too.
- **The baffles.** They are lowered and raised at a hoist's speed ([SetTrusses](#settrusses)).

### SetFixtures

An `Index` outside its group's Fixtures is refused with the group and its size (`Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.`, `… is -1, before the first head of Apron, …`), and one without `Group` or `Id` counts nothing and is refused (`Command.Fixtures[1].Index counts the heads of a group, so it comes with Group.`). An `Id` is the place in `RigLayout::Fixtures()`.

The parameters are the targets a head's mechanics move to: a head turns, fades, zooms and changes wheel at its personality's speeds (`FixturePersonality.h`, the Robe FORTE's class), so a programmed value moves from where the head is, and the stage draws where the head really is. A tilt past 135° is taken and the head stops at 135°, as the real unit does.

The stage also draws three values of each head that its mechanics report and no command sets, which `GetState` does not answer: where the animation wheel has turned (degrees, 0 up to 360), how far the prism's arm has swung in (0 to 1; `Prism` names the prism once the arm is half in) and the strobe's clock (seconds, while the shutter strobes, else 0), which runs on while the desk holds the transport, as a real head keeps flashing, and stands in a capture's hold.

The gap columns hold 13, 12, 11, 11 and 10 heads a column from the wall out.

### SetTrusses

A Flown batten's `Index` is its place in `RigLayout::FlownBattens()`. `Height` and `Tilt` are where the truss's two chain hoists take it: at most 0.467 m/s and 0.933 m/s² each (`HoistPersonality.h`, the CyberHoist II CH0500S), so a truss flown 6 m takes 13 s, and one let go of rides back into the Score at the same speed. A jump of the transport lands it there at once.

`Travel` is refused for a Rail (`Command.Rails[0].Parameters.Travel is a flown batten's: a rail stands on the deck and travels nowhere.`).

### SetLasers

An `Index` is the place in `RigLayout::LaserProjectors()`: the low pair, the wing pair, the upper pair, each left before right, then the gap columns', lower before upper, so a `Gap`'s projectors are 6 + 2 `Gap` and 7 + 2 `Gap`. An entry names its projectors one way: a `Gap` with a bank other than `Gaps` is refused (`Command.Lasers[1].Gap names a gap column, whose projectors are in the bank Gaps, not Upper.`). An entry that names no projector is refused, since its plain `Index` would default to projector 0 (`Command.Lasers[0] names no projector: it gives an Index, a Bank or a Gap.`), and so is an `Index` beside a `Bank` or a `Gap`, which would be passed over (`Command.Lasers[0].Index is not read beside a Bank or a Gap: the entry names its projectors by one or the other.`).

Every projector is a 30 W RGB show laser (`LaserPersonality.h`, Laserworld's PL-30.000RGB MK3) with one beam, which its scanners carry along a figure in a box the desk places in the scan field, 25° either side of the projector's axis. Whatever it draws shares the one beam's light, so a single beam is the strongest and a wide sheet the faintest. The stage shows the mean of the scans, a steady figure, as an eye sees it. What lies outside the scan field is not drawn, and light that would cross the audience less than 3 m over the floor is blanked by the projector's safety zone, as a real projector's stored zones do in every mode. Light toward the camera of any View is blanked round its lens and dimmed beside it, whichever View is watched. The desk takes any look, and the stage shows what the projector would.

Each channel of `Color` modulates the red (638 nm), green (520 nm) or blue (450 nm) diode line; at like power the green line looks five times the red one. A `Height` bends a line into a wave of one and a half lengths. A look nothing sets but its colour and level is one beam along the projector's axis.

### SetStrobes

An `Index` is the place in `StrobeField`'s order, 7 `Row` + `Column`. An entry names one strobe by its `Index`, a row, a column, the one where a row and a column cross, or, with none of the three, the whole field; an `Index` beside a `Row` or a `Column` is refused, naming the `Index`.

- **Setting `Mode` starts the flashes** at the moment the command is taken, also where the strobe had the mode already, so a `Flash` with a `Rate` of 0 is struck again by sending it again. A field sent without `Mode` changes how the flashes that run look.
- **The chase.** `SpreadAlong` and `SpreadAcross` are beats of the desk's tempo from the first row or column to the last, so a chase follows a programmed `Tempo`.
- **Held**, the transport stops the Score's flashes with it, so a held moment never leaves the room flashing; what the programmer started runs on as the heads' shutters do.

### SetPixelLines

A line's tubes are a metre long, 87 places from its end over the stage (`From` and `To` in metres from there), and an entry programs those whose middles lie in its stretch, both ends counted: a stretch that holds no middle is refused, naming `To`. A place left out of a line, under a strobe or where a hoist or a baffle passes, takes the command and shows nothing. The six spine LEDs beside the lines play the Score's chase and take no command.

- **Setting `Source` starts the movement** at the moment the command is taken, also where the tube had the source already. A field sent without `Source` changes how what runs looks.
- **What travels is laid out along the whole line**, so two stretches programmed in one command run on into each other.
- **Held**, the transport stops the Score's runners with it; what the programmer started runs on.
- **`Screens`** reads the LED wall's picture across its whole width, and from 10.4 to 18 m up as the line goes from the stage to the back: the wall's upper half laid over the hall.

### SetScreens, SetScreenPresets and RemoveScreenPresets

A use puts one picture on some of the 39 LED panels: the main wall, its ten wings, the booth's front, the seven rails and the twenty flown battens, each batten one panel with two faces. The picture is a screen preset or a stack of one to four layers, and a layer is what a generator draws from its parameters.

- **A use is whole.** It takes the place of everything its panels showed, the show's look and motif included. Its fields are plain but for the layers' parameters, so one a use leaves out takes its default: a layer's is its generator's, never the value the show's own look plays that generator with, and never what the panels had. Only a palette left out is the show's, the two colours of `Screens` in `SetShow`. A panel no use covers keeps what it shows; where two uses of a command cover one panel, the later wins.
- **One picture, one way.** A use gives a `Preset` or `Layers`. Both are refused (`Command.Uses[0].Preset is not read beside Layers: a use shows a preset or layers of its own.`), and so is neither, at the use (`Command.Uses[0] shows nothing: it gives a Preset or Layers.`). A preset without layers is refused at `Command.Presets[0]`.
- **Empty is left out.** In `SetScreens` and `SetScreenPresets` an empty list, name or object counts as left out, and so does a number or a truth value equal to the one its field starts with. `GetState` writes every field of a use and of a preset, so what it answers is a command as it stands.
- **Names.** Layers and overrides are told apart by their names, capitals aside, so two of one name in a list are refused. A layer has a `Name` and a `Generator`, or the whole command is refused.
- **Defaults per generator.** What a layer leaves out is the generator's own (`ScreenDefaults.cpp`), and what a generator does not say is the layer's (`FScreenLayer`), so a name and a generator alone make a picture meant to be seen. An effect's come from its kind the same way.
- **Channels without a spread.** A layer's numbers are [channels](#channels), but a picture has one value for all its panels: more than one of `Values` or of a phaser's `Phases` is refused. What differs from panel to panel is the phase, and the use's `PhaseAcross` spreads it over the places of its `Selection` as a phaser's phases are.
- **The panels' order.** A group's panels count from the audience's left. Those at one place across the stage are one line, in the order the wall, the wings, the booth, the rails, the battens; the cells are the battens' banks, from the stage into the hall, with every other panel in the first. A panel has no pan and no tilt, so a mirrored one is refused, naming it.
- **Effects.** Each kind reads some of `Amount`, `Angle`, `Size`, `Count`, `Seed` and `Beats` (`ScreenEffectFields.cpp`), in ranges of its own; a field it does not read is refused, naming the field and the kind.
- **24 pictures at most.** A layer draws one picture, or as many as its [drawing](#setscreendrawings-and-removescreendrawings) costs, times its echoes, times three where a split, a glitch or both part its colours, times three where it is posterised, whatever the effects' `Wet`, `Size` and `Amount`. The desk asks for the colour of a posterised layer at three places, its own and two beside it, to know how wide the edge between two steps is; two `Posterise` on a layer ask no more often than one, and a mask is asked once. A drawing is held to the same, although it costs less than it counts for (ADR 0042); an echo's `Count` that a phaser moves counts by its highest step. A stack that draws more than 24 at a point (`ScreenStackCost.h`), a use's overrides laid over it, is refused: `SetScreens` names the use's `Layers` or `Preset`, and `SetScreenPresets` the preset's `Layers`, also where a use on the panels overrides the preset past the limit.
- **A mask.** A layer of any generator takes a `Mask`, a [drawing](#setscreendrawings-and-removescreendrawings) by its name: the layer shows where the drawing covers, after its effects, with its glow and in its blend, and what lies beneath stays as it is elsewhere. The mask has its own place in the frame, its own `Level` (at 0 the layer shows whole) and its own ways to draw the drawing on, runs in the layer's cycle, and takes the effects `Pixelate`, `Twirl`, `Warp`, `Glitch`, `ZoomPulse` and `Echo`; one that works on colours or light is refused, since a mask has neither. An override changes single fields of it, and gives a layer without a mask one only where it names a `Drawing`. A mask counts for what its drawing costs, times its echoes, beside its layer.
- **Presets.** They work as the colours' do ([above](#setcolorpresets-and-removecolorpresets)): the desk looks the name up in every frame, holds 64, keeps them in no file and on no channel, refuses a name nobody stored, and leaves what showed a removed one with the layers it had last.
- **A cycle carries on** where the panels showed the same preset, or layers of a use's own, with a layer of the same name and generator; `bIsResynced` starts every cycle on the show's clock instead.
- **A crossing** starts with the command or on the show's next beat, bar or phrase, and `GetState` says how far each use has come (`Crossed`, 0 to 1). A `Cut` reads no `Beats`.

### SetScreenDrawings and RemoveScreenDrawings

`SetScreenDrawings` stores one to four SVGs under names, and a layer of the generator `Drawing` shows the one its `Drawing` names. A layer of any other generator names none there, and may be [masked](#setscreens-setscreenpresets-and-removescreenpresets) by one; an override may name another drawing.

- **Whole or not at all.** All of a command's drawings are stored or none. One that is stored under a name the desk holds shows from the next frame on in every layer that names it. A removed drawing stays in the layers that show it, and no command can name it any more.
- **32 at most.** The desk holds 32, in no file and on no channel. A removed one counts until no use and no preset shows it any more, and the refusal of one too many names a use or a preset that still does. A logo keeps less than 2 MB and no drawing more than 50 MB, so a full desk stays under 1.6 GB.
- **The answer waits.** The stage reads and builds a drawing beside the show, in at most about a second, and answers once it is stored (`DrawingQueue.h`). A drawing that waits for others is answered in up to seven. At most six drawings in four commands wait, 1,048,576 characters together; a further command is refused until one is answered. The answer is the `ReturnValue` alone.
- **Over WebSocket** the call goes as the message `stage.setScreenDrawings`, with the `Parameters` of an `http` message. The engine answers an `http` message at once, so the call is refused there, and `stage.setScreenDrawings` refuses every other call.
- **A refusal** names the field, the line, the element and its `id`, and what to do: `Command.Drawings[0].Svg is refused at line 5, <text> "t": text is not taken, since the stage has no fonts; convert the lettering to outlines.`
- **What it costs.** A drawing counts for 1 to 8 of the [24 pictures](#setscreens-setscreenpresets-and-removescreenpresets) of a stack, by what its fullest place takes to draw (`SvgCost.h`), where a group with an opacity takes as much as a shape more; `Glow`, `Outline`, repeats, a use on the frame `Panel` and elements that fade can raise it. The client counts it as one, since it does not read the file. The stage refuses what goes past 24 and names each way that by itself lowers the count (`ScreenStackAdvice.h`).
- **An element's `Level`** fades all of it as one, as a group's `opacity` does in SVG: its shapes do not show through each other. It is a share of the light, where `opacity` is one of the colour's steps in sRGB. A part stands in at most four such elements and groups with an opacity at once; an element beyond them fades shape by shape. An element counts as fading from the start where a value, a phaser or a swing of its `Level` comes below 1.
- **Under an echo** a drawing shows as it was then: where it stood, how far it was drawn, filled and uncovered, and its elements' `Level` and `Draw`. Its colours, `Glow` and `Level` are those of now, as for every other generator.

The stage reads this part of SVG (`SvgReader.cpp`) and refuses the rest rather than leave it out:

- **Elements.** `svg`, `g`, `defs`, `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `linearGradient`, `radialGradient`, `stop` and `style`; `title`, `desc` and `metadata` are passed over. No text, `use`, `symbol`, `image`, `pattern`, `clipPath`, `mask`, `filter`, `marker`, script, animation or nested `svg`.
- **Style.** Fills with their rule, strokes with width, caps, joins and dashes, opacities, plain colours and the drawing's own gradients, as attributes, in `style` attributes or in rules that pick by one name, class or `id`. No `!important`, no rule that begins with `@`, no blend mode. `transform` is an attribute alone, and none of the outermost `svg`, which CSS turns about another point. A property with a browser's prefix (`-webkit-opacity`) is refused where it is one the stage reads without it; those of drawing programs are passed over.
- **Size.** A `viewBox`, or a `width` and a `height`, at most 32 times as long one way as the other.
- **Limits** (`SvgLimits.h`). 262,144 characters, 512 elements, 32 deep, 64 attributes an element, 256 painted shapes, 256 style rules, 16 stops a gradient and 4 groups with an opacity in each other. All its curves and lines come to 16,384 straight pieces at most, and the pens of its dashed lines are set down and lifted 32,768 times. A place where too many edges, surfaces or groups with an opacity lie over each other is refused by what it costs, and a drawing that is dear to make in several ways by its work (`SvgWork.h`): 400 million rounds, about a second.

An example that uses most of it, a disc with a gradient behind a dashed ring:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <style>
    .line { fill: none; stroke: #0af; stroke-width: 3; stroke-linecap: round }
  </style>
  <defs>
    <radialGradient id="glow">
      <stop offset="0" stop-color="white" />
      <stop offset="1" stop-color="#0af" stop-opacity="0" />
    </radialGradient>
  </defs>
  <circle id="disc" cx="32" cy="32" r="20" fill="url(#glow)" />
  <g id="ring" transform="rotate(-90 32 32)">
    <circle class="line" cx="32" cy="32" r="28" stroke-dasharray="12 10" />
  </g>
</svg>
```

A layer can change `disc` and `ring` by their `id` (`Elements`), and `GetState` lists both under `ScreenDrawings`.

### The limit on flicker

One limit stands behind the desk (`Source/Perihelion/Private/Stage/FlickerLimit.h`, the design sheet's decision 15): at most 3 flashes in any second, 334 ms apart, and at most 5 in any 5 seconds, over the heads' shutters, the strobes, the pixel lines and the LED walls together. Each group of LED panels (the wall, the wings, the booth, the rails, the battens) and every combination of them is held to the same numbers for itself, by its share of the panels' area, and only the group that flashed is dimmed. It takes a command as it is, plays what the limit allows, and says so:

- **In the answer.** `SetShow`, `SetFixtures`, `SetStrobes`, `SetPixelLines`, `SetScreens`, `SetColorPresets` and `SetScreenPresets` answer with `ReturnValue` beside the `Command`, and `SetScreenDrawings` with `ReturnValue` alone, whose `FlashForecast` speaks for the whole room in the five seconds from the command on, as the desk stands then: `NoneHeldBack`, or `SomeHeldBack` where the limit will leave out a flash. Which rate comes through whole hangs on all that flashes, so it is no range of a field.
- **Still looking.** A picture the programmer holds on the panels that moves takes long to look ahead at, so while the show runs the answer says `Looking` and a task looks on beside the show (`FlashForecaster.h`). The state tells what it finds, and a push carries it to who subscribed. A newer command starts the look anew.
- **In the state.** `FlashForecast` is the forecast since the last command that can change the room's light, `SetTransport`, `Release` and `SetFlashes` included, which answer nothing of it. `MostFlashesASecond` and `MostFlashesInFiveSeconds` are the two numbers, and `FlashesHeldBack` counts the flashes left out since the stage started, those of one moment as one.

No field, route or console variable lifts it.

### SetFlashes

The limit makes flashes rarer; this softens them for a viewer sensitive to them, and answers the warning that stands before the first Show of a session (the design sheet's decision 15). A field left out stays as it is.

- **`bAreSoftened`** goes through the desk (`SoftenedLight.h`), after the Score and the Programmer and before the limit: a Strobe swells to 0.05 of full and fades, a Fixture whose Shutter flashes stands open at the same 0.05, and a Fixture or a pixel line asked to brighten by more than a tenth of its light in one step swells there by 0.2 of full a second. Nothing else of the frame changes.
  - **Kept.** The stage writes the choice into its own settings file (`Saved/Config/MacEditor/GameUserSettings.ini`) when a command or the warning's switch changes it, and starts the next session with it.
- **`bIsWarningGiven`** set to true takes the warning down and lets a show that waited for it play. Set to false it stops the show where it is and warns the next viewer. While it is false every flash is softened, whatever `bAreSoftened` says, so the state's `bAreFlashesSoftened` is the viewer's choice and not what the lights do then.
- **A run nobody watches** (agent mode, the Automation tests, a run without a window) gives no warning, and neither reads nor writes the kept choice, so a capture shows the same picture whatever the last viewer chose.

### GetState

`ColorPresets` lists the colour presets as they stand: `Key`, `Accent`, then the stored ones in the order they were first stored. `ScreenPresets` lists the screen presets in that order, `ScreenDrawings` the drawings, each with the `id`s of its elements and without its text, and `Screens` the uses the programmer holds, a later one over an earlier. `bAreScreensHeldBack` is true while the stage dims what the panels were asked for: a picture brighter than they are rated for, or a flash the limit leaves out.

`HeadsWithoutImage` counts the lit heads that drew a plain disc in the last frame for want of an image. The rig holds 64 images at once (`FixtureOptics::ImageCount`), one for every difference in gobo, angle, wheel, prism, iris or blade; heads that differ in focus or frost alone share one where the tiles run short, so a blur leaves no head without (`ImageTiles.h`). A client that reads a number above zero asks for fewer different gobos and angles at once: one angle for a group, or a turn all its heads make together. The count is worked out with the frame and not from the picture, so a stage that draws nothing answers it too, and a command shows in it one frame later. The rig also logs a warning each time it runs over.

`Tempo`, `Beat` and `Act` are the programmed clock's where it is programmed, and the transport's otherwise: the tempo is then 128 times the rate.

### GetApi

- **`Version`**, an int from 1 (`APerihelionStage::ApiVersion`), is raised by every change a client would see, whether it adds, removes or renames: a function, a command's field, an enumerator, a range, a field of the state, a readable property, a WebSocket message or the push's form. A client calls `GetApi` before it sends anything else and goes on only where the version is the one it was built for. A spec (`Perihelion.PerihelionStage`) holds a fingerprint of all of it per version, so a change that leaves the version standing fails, naming the entry to add.
- **`WebSocketMessages`** names the stage's own messages, which `GET /remote/info` does not list beside the HTTP routes.

## State push

A WebSocket client of `127.0.0.1:30020` subscribes to the stage's state with `{"MessageName": "stage.subscribe", "Parameters": {}}` and ends it with `stage.unsubscribe`. It then receives `{"Type": "StageStateChanged", "Extent": "Whole", "State": {…}}` once, and `{"Type": "StageStateChanged", "Extent": "Changes", "State": {…}}` whenever the state changed from the one it was pushed last, at most ten times a second.

- **`Whole`**: `State` has every field `GetState` answers with. Each `stage.subscribe` is answered with one, also on a connection that is subscribed already.
- **`Changes`**: `State` has only the fields that changed, each with its whole new value: put it in place of the one before. A field that is missing did not change, and a list that became empty is there as `[]`.
- **Within a field** the values are written as `GetState` writes them, an optional value in an object under its own name (`"Beats": {"Beats": 16}`), but what says nothing is left out: an empty list, an empty name, an unset optional value, a channel without values, phaser and swing, and a mask that gives nothing. Everything else is always there.

The two routes take nothing else and change nothing on the stage; the stage pushes nothing to a client that did not subscribe, and a closed connection ends its subscription.

## The client

`@microeinhundert/perihelion-remote-control` ([`packages/remote-control/`](../packages/remote-control/README.md)) is the typed client of these functions, and `npm run unreal:remote -- <command>` in `apps/stage/` its command line (`-- <command> --help` lists a command's flags with their ranges). The client checks every value against the guard's ranges, which its schemas hold, before it sends anything and fails with `RemoteCommandInvalid` where one is outside, and it turns the guard's 403 to a command into `RemoteCommandRefused`, with the field's path from the answer's `field` key and the reason.

It asks for `GetApi` once per connection, before the first operation, and fails with `StageVersionUnsupported`, naming both versions, where the stage's is another than `STAGE_API_VERSION`, the one it was built for ([its README](../packages/remote-control/README.md#the-version-of-the-stages-api) says why no other is taken); its `api` reads the answer from a stage of any version.

Its requests carry `Content-Length`: their body is bytes of a known length, never a stream, so `fetch` sends it whole rather than chunked, which the engine's HTTP server does not read ([below](#a-session-with-the-stage)); a test holds it on a real socket.

Tests of the client read the stage's C++ and fail where the client differs from it, so the two change together, and with them the docs' reference, which prints the client's schemas:

- **Ranges, types and version.** One reads the ranges from the guard (`Source/Perihelion/Private/Stage/CommandRanges.cpp`, with the constants its headers define), the types of the commands' fields and the API's version (`Public/Perihelion*.h`). It fails where a schema of the client takes another range, a fraction for an integer field or the other way round, and where the client is built for another version.
- **Limits.** One reads how long a name may be, how many presets the stage stores and how many values, steps and phases a channel takes (`Names.h`, `ColorPresets.h`, `ScreenPresets.h`, `SpreadLimits.h`), and holds the client to take as many and refuse one past it (`desk-limits.test.ts`). The client counts the presets of one command alone: only the stage knows how many it holds already.
- **Refusals.** One reads the keys the guard writes into a refusal (`BodyOf` in `RemoteControlGuard.cpp`).
- **Defaults.** One reads the values the C++ gives a command's fields where a request leaves them out (`command-defaults.test.ts`).
- **Channels.** One reads the channels of `EPerihelionChannel` and holds the glossary's **Desk** to them (`desk-channels.test.ts`), as the first does the client.
- **The screens' tables.** One reads what each generator and each kind of effect takes (`ScreenDefaults.cpp`, `ScreenEffectFields.cpp`; `screen-tables.test.ts`).

They read the C++ itself rather than data the engine writes out (#2488): CI runs them on every pull request without the engine, so a range changed on one side alone fails there and not only in `unreal:test` on a Mac; a header they cannot read fails as `CppUnreadable` rather than passing; and generated data would add a committed build product outside `Content/` (ADR 0034). The price is that a change to the headers' form needs the parse changed with it. As the guard allows, the client reads only `Seconds`, `View` and `ControlSource` and writes no property.

## Command line

A run holds a View and moment from the start, so a capture shows the same picture every time: `-PerihelionView=<View>` (its name, or in kebab case, `in-crowd`), `-PerihelionTime=<seconds>` and `-PerihelionPaused`. A value the stage cannot read is logged (`LogPerihelionStage`) and ignored.

Three switches are about the flashes: `-PerihelionSoftFlashes` softens them for the run alone (`unreal:capture -- --soft-flashes`), `-PerihelionWarned` starts the show without the warning (`unreal:game -- --warned`), and `-PerihelionWarning=start` or `=choice` shows the warning in a run that would give none, opened on its button or on its switch (`unreal:capture -- --warning start`).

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

Real requests and answers, sent from Node, from a request written by hand on a socket and from a headless Chromium to a game started the same way (Unreal 5.9.0, 22 December 2026), in the order below, in one run, except for `GetApi`: that run's stage spoke version 1, and the answer below is a version 3 stage's, from a run of its own started with `npm run unreal:game` (22 December 2026); a [later session](#a-session-with-the-smoke-machines-and-the-confetti-cannons) has version 4's. Version 3 took a View out of `EPerihelionView` and changed nothing else, so the other answers of these sessions stand. `GetApi`, then a refused `SetView` from the Director's origin, without an origin and from another:

```json
GetApi {}
→ 200 {"ReturnValue":{"Version":3,"WebSocketMessages":["stage.subscribe","stage.unsubscribe"]}}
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

### A third session

The requests of the docs' examples no session above holds, sent from Node to a game started with `npm run unreal:game` (Unreal 5.9.0, a version 2 stage, 22 December 2026), in the order below, in one run; one long answer is broken between its entries. A command that leaves out a field of `SetView` or `SetTransport` is taken with the field's default:

```json
SetLasers {"Command":{"Lasers":[{"Index":1,"Parameters":{"Pattern":{"Pattern":"Line"},"Beams":{"Beams":5},"Width":{"Width":30},"Tilt":{"Tilt":-8},"Color":{"Color":{"R":0,"G":1,"B":0,"A":1}},"Level":{"Level":1}}}]}}
→ 200 {"Command":{"Lasers":[{"Index":1,"Bank":{},"Gap":{},"Parameters":{"Pattern":{"Pattern":"Line"},"Beams":{"Beams":5},"Pan":{},"Tilt":{"Tilt":-8},"Width":{"Width":30},"Height":{},"Roll":{},"Fill":{},"Phase":{},"Color":{"Color":{"R":0,"G":1,"B":0,"A":1}},"Level":{"Level":1}}}]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"RearTruss"},"Index":{"Index":40},"Parameters":{"Tilt":{"Tilt":15},"Dimmer":{"Dimmer":1},"Zoom":{"Zoom":14},"RotatingGobo":{"RotatingGobo":3}}}]}}
→ 200 {"Command":{"Fixtures":[{"Id":{},"Group":{"Group":"RearTruss"},"Index":{"Index":40},"Parameters":{"Pan":{},"Tilt":{"Tilt":15},"MoveSpeed":{},"Dimmer":{"Dimmer":1},"Shutter":{},"ShutterMode":{},"StrobeRate":{},"Cyan":{},"Magenta":{},"Yellow":{},"Color":{},"Cto":{},"ColorWheel":{},"Zoom":{"Zoom":14},"FocusDistance":{},"Iris":{},"LightFrost":{},"HeavyFrost":{},"RotatingGobo":{"RotatingGobo":3},"RotatingGoboAngle":{},"RotatingGoboSpeed":{},"StaticGobo":{},"StaticGoboSpeed":{},"AnimationWheel":{},"AnimationWheelSpeed":{},"Prism":{},"PrismAngle":{},"PrismSpeed":{},"Framing":[],"FramingRotation":{}}}]}}
SetView {"Command":{"View":"Floor"}}
→ 200 {"Command":{"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1}}
SetTransport {"Command":{"Seconds":9.4,"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":9.4000000000000004,"bIsPlaying":false,"Rate":1}}
SetView {"Command":{"View":"Crane"}}
→ 200 {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1}}
SetTransport {"Command":{"Seconds":47.4,"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":47.399999999999999,"bIsPlaying":false,"Rate":1}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Rails"},"Parameters":{"Dimmer":{"Dimmer":1},"Zoom":{"Zoom":10},"Color":{"Color":{"R":1,"G":0,"B":0,"A":1}}}}]}}
→ 200 {"Command":{"Fixtures":[{"Id":{},"Group":{"Group":"Rails"},"Index":{},"Parameters":{"Pan":{},"Tilt":{},"MoveSpeed":{},"Dimmer":{"Dimmer":1},"Shutter":{},"ShutterMode":{},"StrobeRate":{},"Cyan":{},"Magenta":{},"Yellow":{},"Color":{"Color":{"R":1,"G":0,"B":0,"A":1}},"Cto":{},"ColorWheel":{},"Zoom":{"Zoom":10},"FocusDistance":{},"Iris":{},"LightFrost":{},"HeavyFrost":{},"RotatingGobo":{},"RotatingGoboAngle":{},"RotatingGoboSpeed":{},"StaticGobo":{},"StaticGoboSpeed":{},"AnimationWheel":{},"AnimationWheelSpeed":{},"Prism":{},"PrismAngle":{},"PrismSpeed":{},"Framing":[],"FramingRotation":{}}}]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"RearTruss"},"Index":{"Index":40},"Parameters":{"Pan":{"Pan":0},"Tilt":{"Tilt":15},"Zoom":{"Zoom":14},"FocusDistance":{"FocusDistance":17},"Dimmer":{"Dimmer":1},"Shutter":{"Shutter":1},"RotatingGobo":{"RotatingGobo":3},"RotatingGoboAngle":{"RotatingGoboAngle":30}}}]}}
→ 200 {"Command":{"Fixtures":[{"Id":{},"Group":{"Group":"RearTruss"},"Index":{"Index":40},"Parameters":{"Pan":{"Pan":0},"Tilt":{"Tilt":15},"MoveSpeed":{},"Dimmer":{"Dimmer":1},"Shutter":{"Shutter":1},"ShutterMode":{},"StrobeRate":{},"Cyan":{},"Magenta":{},"Yellow":{},"Color":{},"Cto":{},"ColorWheel":{},"Zoom":{"Zoom":14},"FocusDistance":{"FocusDistance":17},"Iris":{},"LightFrost":{},"HeavyFrost":{},"RotatingGobo":{"RotatingGobo":3},"RotatingGoboAngle":{"RotatingGoboAngle":30},"RotatingGoboSpeed":{},"StaticGobo":{},"StaticGoboSpeed":{},"AnimationWheel":{},"AnimationWheelSpeed":{},"Prism":{},"PrismAngle":{},"PrismSpeed":{},"Framing":[],"FramingRotation":{}}}]}}
SetTrusses {"Command":{"Rails":[],"Flown":[{"Index":0,"Parameters":{"Height":{"Height":14},"Tilt":{"Tilt":10},"Travel":{"Travel":0.2}}}]}}
→ 200 {"Command":{"Rails":[],"Flown":[{"Index":0,"Parameters":{"Height":{"Height":14},"Tilt":{"Tilt":10},"Travel":{"Travel":0.20000000000000001}}}]}}
SetLasers {"Command":{"Lasers":[{"Bank":{"Bank":"Low"},"Parameters":{"Level":{"Level":0}}},{"Bank":{"Bank":"Wing"},"Parameters":{"Level":{"Level":0}}},{"Bank":{"Bank":"Upper"},"Parameters":{"Level":{"Level":0}}},{"Bank":{"Bank":"Gaps"},"Parameters":{"Level":{"Level":0}}},{"Index":0,"Parameters":{"Pattern":{"Pattern":"Line"},"Width":{"Width":30},"Tilt":{"Tilt":-8},"Level":{"Level":1},"Beams":{"Beams":5},"Color":{"Color":{"R":1,"G":0,"B":0,"A":1}}}},{"Index":1,"Parameters":{"Pattern":{"Pattern":"Line"},"Width":{"Width":30},"Tilt":{"Tilt":-8},"Level":{"Level":1},"Beams":{"Beams":5},"Color":{"Color":{"R":0,"G":1,"B":0,"A":1}}}}]}}
→ 200 {"Command":{"Lasers":[
  {"Index":0,"Bank":{"Bank":"Low"},"Gap":{},"Parameters":{"Pattern":{},"Beams":{},"Pan":{},"Tilt":{},"Width":{},"Height":{},"Roll":{},"Fill":{},"Phase":{},"Color":{},"Level":{"Level":0}}},
  {"Index":0,"Bank":{"Bank":"Wing"},"Gap":{},"Parameters":{"Pattern":{},"Beams":{},"Pan":{},"Tilt":{},"Width":{},"Height":{},"Roll":{},"Fill":{},"Phase":{},"Color":{},"Level":{"Level":0}}},
  {"Index":0,"Bank":{"Bank":"Upper"},"Gap":{},"Parameters":{"Pattern":{},"Beams":{},"Pan":{},"Tilt":{},"Width":{},"Height":{},"Roll":{},"Fill":{},"Phase":{},"Color":{},"Level":{"Level":0}}},
  {"Index":0,"Bank":{"Bank":"Gaps"},"Gap":{},"Parameters":{"Pattern":{},"Beams":{},"Pan":{},"Tilt":{},"Width":{},"Height":{},"Roll":{},"Fill":{},"Phase":{},"Color":{},"Level":{"Level":0}}},
  {"Index":0,"Bank":{},"Gap":{},"Parameters":{"Pattern":{"Pattern":"Line"},"Beams":{"Beams":5},"Pan":{},"Tilt":{"Tilt":-8},"Width":{"Width":30},"Height":{},"Roll":{},"Fill":{},"Phase":{},"Color":{"Color":{"R":1,"G":0,"B":0,"A":1}},"Level":{"Level":1}}},{"Index":1,"Bank":{},"Gap":{},"Parameters":{"Pattern":{"Pattern":"Line"},"Beams":{"Beams":5},"Pan":{},"Tilt":{"Tilt":-8},"Width":{"Width":30},"Height":{},"Roll":{},"Fill":{},"Phase":{},"Color":{"Color":{"R":0,"G":1,"B":0,"A":1}},"Level":{"Level":1}}}]}}
SetShow {"Command":{"Clock":{"Tempo":{"Tempo":124},"Beat":{"Beat":32.5}}}}
→ 200 {"Command":{"Clock":{"Seconds":{},"Tempo":{"Tempo":124},"Beat":{"Beat":32.5},"Pulse":{},"Bar":{},"Phrase":{},"PhraseBeat":{},"Act":{}},"Palette":{"Primary":{},"Secondary":{}},"Cue":{"Cue":{"Focus":{},"Motif":{},"BackdropLevel":{},"Laser":{},"Gel":{}},"Level":{},"Beat":{}},"Screens":{"Look":{},"Motif":{},"MotifLevel":{},"BackdropLevel":{},"WallLevel":{}},"Effects":{"Flames":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"Sparks":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"FlameLevel":{},"Jets":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"JetMask":{}},"bAreBafflesFlownIn":{}}}
SetShow {"Command":{"Effects":{"Flames":{"StartSeconds":{"StartSeconds":61.25},"DurationSeconds":{"DurationSeconds":1.9}}}}}
→ 200 {"Command":{"Clock":{"Seconds":{},"Tempo":{},"Beat":{},"Pulse":{},"Bar":{},"Phrase":{},"PhraseBeat":{},"Act":{}},"Palette":{"Primary":{},"Secondary":{}},"Cue":{"Cue":{"Focus":{},"Motif":{},"BackdropLevel":{},"Laser":{},"Gel":{}},"Level":{},"Beat":{}},"Screens":{"Look":{},"Motif":{},"MotifLevel":{},"BackdropLevel":{},"WallLevel":{}},"Effects":{"Flames":{"bIsRunning":{},"StartSeconds":{"StartSeconds":61.25},"DurationSeconds":{"DurationSeconds":1.8999999999999999},"Elapsed":{}},"Sparks":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"FlameLevel":{},"Jets":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"JetMask":{}},"bAreBafflesFlownIn":{}}}
SetShow {"Command":{"Screens":{"Look":{"Look":"Rings"},"Motif":{"Motif":"Ripple"},"MotifLevel":{"MotifLevel":0.8},"BackdropLevel":{"BackdropLevel":0.3}}}}
→ 200 {"Command":{"Clock":{"Seconds":{},"Tempo":{},"Beat":{},"Pulse":{},"Bar":{},"Phrase":{},"PhraseBeat":{},"Act":{}},"Palette":{"Primary":{},"Secondary":{}},"Cue":{"Cue":{"Focus":{},"Motif":{},"BackdropLevel":{},"Laser":{},"Gel":{}},"Level":{},"Beat":{}},"Screens":{"Look":{"Look":"Rings"},"Motif":{"Motif":"Ripple"},"MotifLevel":{"MotifLevel":0.80000000000000004},"BackdropLevel":{"BackdropLevel":0.29999999999999999},"WallLevel":{}},"Effects":{"Flames":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"Sparks":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"FlameLevel":{},"Jets":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"JetMask":{}},"bAreBafflesFlownIn":{}}}
SetFixtures {"Command":{"Fixtures":[{"Id":{"Id":27},"Parameters":{"Dimmer":{"Dimmer":0.5}}}]}}
→ 200 {"Command":{"Fixtures":[{"Id":{"Id":27},"Group":{},"Index":{},"Parameters":{"Pan":{},"Tilt":{},"MoveSpeed":{},"Dimmer":{"Dimmer":0.5},"Shutter":{},"ShutterMode":{},"StrobeRate":{},"Cyan":{},"Magenta":{},"Yellow":{},"Color":{},"Cto":{},"ColorWheel":{},"Zoom":{},"FocusDistance":{},"Iris":{},"LightFrost":{},"HeavyFrost":{},"RotatingGobo":{},"RotatingGoboAngle":{},"RotatingGoboSpeed":{},"StaticGobo":{},"StaticGoboSpeed":{},"AnimationWheel":{},"AnimationWheelSpeed":{},"Prism":{},"PrismAngle":{},"PrismSpeed":{},"Framing":[],"FramingRotation":{}}}]}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":47.399999999999999,"bIsPlaying":false,"Rate":1,"Tempo":124,"Beat":32.5,"Act":3,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Programmer","ShowSource":"Programmer","FixturesSource":"Programmer","TrussesSource":"Programmer","LasersSource":"Programmer"}}
PUT /remote/object/property {"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","propertyName":"Seconds","access":"READ_ACCESS"}
→ 200 {"Seconds":47.399999999999999}
SetView {"Command":{"View":"Balcony"}}
→ 403 {"errorMessage":"Command.View is no enumerator of EPerihelionView.","field":"Command.View"}
SetTrusses {"Command":{"Rails":[{"Parameters":{"Height":{"Height":12}}}],"Flown":[]}}
→ 200 {"Command":{"Rails":[{"Index":0,"Parameters":{"Height":{"Height":12},"Tilt":{},"Travel":{}}}],"Flown":[]}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
```

A truss entry without an `Index` is taken as the first truss, where a laser entry that names no projector is refused. Then, over one WebSocket connection, each message sent (`→`) 0.7 s after the one before, with every message received (`←`): a request, a batch of two, the same batch with a `SetView` out of its range, which stops none after it, a message of no known name, which goes unanswered, and a change of the compression:

```json
→ {"MessageName":"http","Parameters":{"RequestId":1,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetTransport","parameters":{"Command":{"Seconds":46.25,"bIsPlaying":true,"Rate":1}},"generateTransaction":false}}}
← {"RequestId":1,"ResponseCode":200,"ResponseBody":{"Command":{"Seconds":46.25,"bIsPlaying":true,"Rate":1}}}
→ {"MessageName":"batch","Parameters":{"Requests":[{"MessageName":"http","Parameters":{"RequestId":3,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetView","parameters":{"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}},"generateTransaction":false}}},{"MessageName":"http","Parameters":{"RequestId":4,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetTransport","parameters":{"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}},"generateTransaction":false}}}]}}
← {"RequestId":3,"ResponseCode":200,"ResponseBody":{"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}}
← {"RequestId":4,"ResponseCode":200,"ResponseBody":{"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}}}
→ the same batch, its SetView with "Zoom":0.5
← {"RequestId":3,"ResponseCode":403,"ResponseBody":{"errorMessage":"Command.Zoom is 0.5, outside 1 to 7.","field":"Command.Zoom"}}
← {"RequestId":4,"ResponseCode":200,"ResponseBody":{"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}}}
→ {"MessageName":"stage.dance","Parameters":{}}
→ {"MessageName":"compression.change","Parameters":{"Mode":"NONE"}}
← {"Type":"CompressionChanged","Mode":"NONE"}
```

A batch wraps whole messages, each with its `MessageName` and `Parameters`; one that holds bare requests (`{"RequestId": …, "URL": …}`) goes unanswered, as an earlier run of the same day showed.

### A session with the smoke machines and the confetti cannons

Real requests and answers of a stage of version 4, sent from Python to a game started with `npm run unreal:game` (Unreal 5.9.0, 23 December 2026), in one run. Version 4 adds four fields to the effects, the smoke machines' two cues, the confetti's shot and how many pieces it throws, and changes nothing else, so the answers of the sessions above stand but for those four, which every answer to `SetShow` has now:

```json
GetApi {}
→ 200 {"ReturnValue":{"Version":4,"WebSocketMessages":["stage.subscribe","stage.unsubscribe"]}}
SetTransport {"Command":{"Seconds":20,"bIsPlaying":true}}
→ 200 {"Command":{"Seconds":20,"bIsPlaying":true,"Rate":1}}
SetShow {"Command":{"Effects":{"SmokeColumns":{"StartSeconds":{"StartSeconds":20.5}}}}}
→ 200 {"Command":{"Clock":{"Seconds":{},"Tempo":{},"Beat":{},"Pulse":{},"Bar":{},"Phrase":{},"PhraseBeat":{},"Act":{}},"Palette":{"Primary":{},"Secondary":{}},"Cue":{"Cue":{"Focus":{},"Motif":{},"BackdropLevel":{},"Laser":{},"Gel":{}},"Level":{},"Beat":{}},"Screens":{"Look":{},"Motif":{},"MotifLevel":{},"BackdropLevel":{},"WallLevel":{}},"Effects":{"Flames":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"Sparks":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"FlameLevel":{},"Jets":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"JetMask":{},"SmokeColumns":{"bIsRunning":{},"StartSeconds":{"StartSeconds":20.5},"DurationSeconds":{},"Elapsed":{}},"SmokeBed":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"Confetti":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"ConfettiPieces":{}},"bAreBafflesFlownIn":{}}}
SetShow {"Command":{"Effects":{"Confetti":{"StartSeconds":{"StartSeconds":20.5}},"ConfettiPieces":{"ConfettiPieces":250000}}}}
→ 200 {"Command":{"Clock":{"Seconds":{},"Tempo":{},"Beat":{},"Pulse":{},"Bar":{},"Phrase":{},"PhraseBeat":{},"Act":{}},"Palette":{"Primary":{},"Secondary":{}},"Cue":{"Cue":{"Focus":{},"Motif":{},"BackdropLevel":{},"Laser":{},"Gel":{}},"Level":{},"Beat":{}},"Screens":{"Look":{},"Motif":{},"MotifLevel":{},"BackdropLevel":{},"WallLevel":{}},"Effects":{"Flames":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"Sparks":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"FlameLevel":{},"Jets":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"JetMask":{},"SmokeColumns":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"SmokeBed":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"Confetti":{"bIsRunning":{},"StartSeconds":{"StartSeconds":20.5},"DurationSeconds":{},"Elapsed":{}},"ConfettiPieces":{"ConfettiPieces":250000}},"bAreBafflesFlownIn":{}}}
SetShow {"Command":{"Effects":{"ConfettiPieces":{"ConfettiPieces":1000001}}}}
→ 403 {"errorMessage":"Command.Effects.ConfettiPieces is 1000001, outside 0 to 1000000.","field":"Command.Effects.ConfettiPieces"}
```

### A session with the strobes, the pixel lines and the limit on flicker

Real requests and answers of a stage of version 6, sent from Node to the game (Unreal 5.9.0, 24 December 2026), in one run with some seconds between the programmes. Version 5 adds `SetStrobes`, the `Strobes` channel, the state's `StrobesSource` and last three fields, and the answer `bIsFlickerLimited` to `SetShow`, `SetFixtures` and `SetStrobes`; version 6 adds `SetPixelLines`, which answers so too, the `PixelLines` channel and the state's `PixelLinesSource`. The sessions above stand but for those:

```json
GetApi {}
→ 200 {"ReturnValue":{"Version":6,"WebSocketMessages":["stage.subscribe","stage.unsubscribe"]}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":3.1395091332495211,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":6.6976194842656449,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0}}
SetStrobes {"Command":{"Strobes":[{"Row":{"Row":0},"Parameters":{"Mode":{"Mode":"Steady"},"Plates":{"Plates":0.3},"Color":{"Color":{"R":1,"G":0.1,"B":0,"A":1}}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{"Row":0},"Column":{},"Parameters":{"Intensity":{},"Plates":{"Plates":0.29999999999999999},"Color":{"Color":{"R":1,"G":0.1,"B":0,"A":1}},"Segments":{},"Mode":{"Mode":"Steady"},"Rate":{},"FlashSeconds":{},"TailSeconds":{},"SpreadAlong":{},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"bIsFlickerLimited":false}}
SetStrobes {"Command":{"Strobes":[{"Row":{"Row":0},"Parameters":{"Intensity":{"Intensity":1},"Mode":{"Mode":"Flash"},"Rate":{"Rate":2},"FlashSeconds":{"FlashSeconds":0.04}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{"Row":0},"Column":{},"Parameters":{"Intensity":{"Intensity":1},"Plates":{},"Color":{},"Segments":{},"Mode":{"Mode":"Flash"},"Rate":{"Rate":2},"FlashSeconds":{"FlashSeconds":0.040000000000000001},"TailSeconds":{},"SpreadAlong":{},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"bIsFlickerLimited":true}}
Release {"Command":{"Channels":["Strobes"]}}
→ 200 {"Command":{"Channels":["Strobes"]}}
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Mode":{"Mode":"Flash"},"Intensity":{"Intensity":1},"Rate":{"Rate":0},"FlashSeconds":{"FlashSeconds":0.05},"TailSeconds":{"TailSeconds":0.2}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{},"Column":{},"Parameters":{"Intensity":{"Intensity":1},"Plates":{},"Color":{},"Segments":{},"Mode":{"Mode":"Flash"},"Rate":{"Rate":0},"FlashSeconds":{"FlashSeconds":0.050000000000000003},"TailSeconds":{"TailSeconds":0.20000000000000001},"SpreadAlong":{},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"bIsFlickerLimited":false}}
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Mode":{"Mode":"Flash"},"Intensity":{"Intensity":0.4},"Rate":{"Rate":0.5},"FlashSeconds":{"FlashSeconds":0.1},"TailSeconds":{"TailSeconds":0.25},"SpreadAlong":{"SpreadAlong":4}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{},"Column":{},"Parameters":{"Intensity":{"Intensity":0.40000000000000002},"Plates":{},"Color":{},"Segments":{},"Mode":{"Mode":"Flash"},"Rate":{"Rate":0.5},"FlashSeconds":{"FlashSeconds":0.10000000000000001},"TailSeconds":{"TailSeconds":0.25},"SpreadAlong":{"SpreadAlong":4},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"bIsFlickerLimited":false}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetPixelLines {"Command":{"Lines":[{"Line":{"Line":3},"From":{"From":20},"To":{"To":40},"Parameters":{"Level":{"Level":0.2},"Color":{"Color":{"R":0,"G":0.4,"B":1,"A":1}}}}]}}
→ 200 {"Command":{"Lines":[{"Line":{"Line":3},"From":{"From":20},"To":{"To":40},"Parameters":{"Level":{"Level":0.20000000000000001},"Color":{"Color":{"R":0,"G":0.4,"B":1,"A":1}},"SecondColor":{},"Source":{},"Length":{},"Spacing":{},"Speed":{},"Tail":{}}}]},"ReturnValue":{"bIsFlickerLimited":false}}
SetPixelLines {"Command":{"Lines":[{"Parameters":{"Source":{"Source":"Runner"},"Level":{"Level":0.2},"Color":{"Color":{"R":0,"G":0.4,"B":1,"A":1}},"SecondColor":{"SecondColor":{"R":0,"G":0,"B":0,"A":1}},"Length":{"Length":8},"Spacing":{"Spacing":24},"Speed":{"Speed":-25},"Tail":{"Tail":0.7}}}]}}
→ 200 {"Command":{"Lines":[{"Line":{},"From":{},"To":{},"Parameters":{"Level":{"Level":0.20000000000000001},"Color":{"Color":{"R":0,"G":0.4,"B":1,"A":1}},"SecondColor":{"SecondColor":{"R":0,"G":0,"B":0,"A":1}},"Source":{"Source":"Runner"},"Length":{"Length":8},"Spacing":{"Spacing":24},"Speed":{"Speed":-25},"Tail":{"Tail":0.69999999999999996}}}]},"ReturnValue":{"bIsFlickerLimited":false}}
Release {"Command":{"Channels":["PixelLines"]}}
→ 200 {"Command":{"Channels":["PixelLines"]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Apron"},"Parameters":{"ShutterMode":{"ShutterMode":"Strobe"},"StrobeRate":{"StrobeRate":10},"Dimmer":{"Dimmer":1}}}]}}
→ 200 {"Command":{"Fixtures":[{"Id":{},"Group":{"Group":"Apron"},"Index":{},"Parameters":{"Pan":{},"Tilt":{},"MoveSpeed":{},"Dimmer":{"Dimmer":1},"Shutter":{},"ShutterMode":{"ShutterMode":"Strobe"},"StrobeRate":{"StrobeRate":10},"Cyan":{},"Magenta":{},"Yellow":{},"Color":{},"Cto":{},"ColorWheel":{},"Zoom":{},"FocusDistance":{},"Iris":{},"LightFrost":{},"HeavyFrost":{},"RotatingGobo":{},"RotatingGoboAngle":{},"RotatingGoboSpeed":{},"StaticGobo":{},"StaticGoboSpeed":{},"AnimationWheel":{},"AnimationWheelSpeed":{},"Prism":{},"PrismAngle":{},"PrismSpeed":{},"Framing":[],"FramingRotation":{}}}]},"ReturnValue":{"bIsFlickerLimited":true}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":30.584603510051966,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":65.247154154777533,"Act":2,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Programmer","ShowSource":"Playback","FixturesSource":"Programmer","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":31}}
SetStrobes {"Command":{"Strobes":[{"Index":{"Index":3},"Row":{"Row":0},"Parameters":{}}]}}
→ 403 {"errorMessage":"Command.Strobes[0].Index is not read beside a Row or a Column: the entry names its strobes by one or the other.","field":"Command.Strobes[0].Index"}
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Rate":{"Rate":4}}}]}}
→ 403 {"errorMessage":"Command.Strobes[0].Parameters.Rate is 4, outside 0 to 3.","field":"Command.Strobes[0].Parameters.Rate"}
SetPixelLines {"Command":{"Lines":[{"From":{"From":10.6},"To":{"To":11.4},"Parameters":{}}]}}
→ 403 {"errorMessage":"Command.Lines[0].To ends the stretch at 11.4, and no tube has its middle between there and 10.6.","field":"Command.Lines[0].To"}
SetPixelLines {"Command":{"Lines":[{"Parameters":{"Speed":{"Speed":61}}}]}}
→ 403 {"errorMessage":"Command.Lines[0].Parameters.Speed is 61, outside -60 to 60.","field":"Command.Lines[0].Parameters.Speed"}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
```

The second `GetState` comes three seconds after the heads were asked for ten flashes a second, of which five at most may play in that time: `FlashesHeldBack` counts what was left out since the start, the show's own rises beside the heads' among them. Then a subscriber of the same stage, held at 31.25 s with the Crane, received the first push, and after a `SetTransport` over the same connection the second:

```json
← {"Type":"StageStateChanged","State":{"Seconds":31.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":66.666666666666671,"Act":2,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":33}}
← {"RequestId":1,"ResponseCode":200,"ResponseBody":{"Command":{"Seconds":46.25,"bIsPlaying":true,"Rate":1}}}
← {"Type":"StageStateChanged","State":{"Seconds":46.382984161376953,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":98.950366210937503,"Act":3,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":33}}
```

### A session with the flash warning and the softened flashes

Real requests and answers of a stage of version 7, sent from Node to a game started with `npm run unreal:game`, its warning unanswered (Unreal 5.9.0, 25 December 2026), in one run. Version 7 adds `SetFlashes` and the state's last two fields. The sessions above stand but for those:

```json
GetApi {}
→ 200 {"ReturnValue":{"Version":7,"WebSocketMessages":["stage.subscribe","stage.unsubscribe"]}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":2.7999999999999998,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":5.9733333333333327,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"bAreFlashesSoftened":false,"bIsFlashWarningGiven":false}}
SetFlashes {"Command":{"bAreSoftened":{"bAreSoftened":true}}}
→ 200 {"Command":{"bAreSoftened":{"bAreSoftened":true},"bIsWarningGiven":{}}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":2.7999999999999998,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":5.9733333333333327,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"bAreFlashesSoftened":true,"bIsFlashWarningGiven":false}}
SetFlashes {"Command":{"bAreSoftened":{"bAreSoftened":true},"bIsWarningGiven":{"bIsWarningGiven":true}}}
→ 200 {"Command":{"bAreSoftened":{"bAreSoftened":true},"bIsWarningGiven":{"bIsWarningGiven":true}}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":4.3575627908110617,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":9.2961339537302656,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"bAreFlashesSoftened":true,"bIsFlashWarningGiven":true}}
SetFlashes {"Command":{"bIsWarningGiven":{"bIsWarningGiven":false}}}
→ 200 {"Command":{"bAreSoftened":{},"bIsWarningGiven":{"bIsWarningGiven":false}}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":4.3575627908110617,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":9.2961339537302656,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"bAreFlashesSoftened":true,"bIsFlashWarningGiven":false}}
SetFlashes {"Command":{"bAreSoftened":{"bAreSoftened":false},"bIsWarningGiven":{"bIsWarningGiven":true}}}
→ 200 {"Command":{"bAreSoftened":{"bAreSoftened":false},"bIsWarningGiven":{"bIsWarningGiven":true}}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":5.4116560436785219,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":11.544866226514181,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"bAreFlashesSoftened":false,"bIsFlashWarningGiven":true}}
SetFlashes {"Command":{"bAreSoftened":true}}
→ 403 {"errorMessage":"Command.bAreSoftened is optional, so it is {} or {\"bAreSoftened\": <value>}; a bare value is not read.","field":"Command.bAreSoftened"}
SetFlashes {"Command":{"bAreSoftened":{"bAreSoftened":1}}}
→ 403 {"errorMessage":"Command.bAreSoftened is a number, not a boolean.","field":"Command.bAreSoftened"}
SetView {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}
→ 200 {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}
SetTransport {"Command":{"Seconds":31.25,"bIsPlaying":false,"Rate":1}}
→ 200 {"Command":{"Seconds":31.25,"bIsPlaying":false,"Rate":1}}
```

The third and the last `GetState` come 1.5 s and 1 s after the warning was given, and find the show playing on from where it stood; the fourth, right after the warning was asked for again, finds it stopped where it was. Then a subscriber received the first push, and after a `SetTransport` over the same connection the others:

```json
← {"Type":"StageStateChanged","State":{"Seconds":31.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":66.666666666666671,"Act":2,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"bAreFlashesSoftened":false,"bIsFlashWarningGiven":true}}
← {"RequestId":1,"ResponseCode":200,"ResponseBody":{"Command":{"Seconds":40,"bIsPlaying":true,"Rate":1}}}
← {"Type":"StageStateChanged","State":{"Seconds":40.118719205260277,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":85.586600971221927,"Act":2,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"bAreFlashesSoftened":false,"bIsFlashWarningGiven":true}}
← {"Type":"StageStateChanged","State":{"Seconds":40.268945835530758,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":85.907084449132284,"Act":2,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"bAreFlashesSoftened":false,"bIsFlashWarningGiven":true}}
```

### A session with the screens, the spreads and the phasers

Real requests and answers of a stage of version 10, but for two answers named below, sent from Node to a game started with `-game -RCWebControlEnable -PerihelionWarned -PerihelionView=Floor -PerihelionTime=2.8 -AgentMode` (Unreal 5.9.0, 27 December 2026), in one run: every example of the documentation, a `Release` between them, the words of more than one word, what is refused, and the drawings.

Since the sessions above, version 8 gave a parameter of the heads and the lasers a list of values, a phaser and a swing, and added the presets, the screens and `FlashForecast`. Version 9 adds the drawings: `SetScreenDrawings` and `RemoveScreenDrawings`, the message `stage.setScreenDrawings`, `ScreenDrawings` in the state, and the fields of a layer from `Drawing` to `Elements`. Version 10 adds the `Mask` of a layer. Version 11 counts a posterised layer three times, so it refuses some stacks that version 10 took; the answers to `GetApi` and to the stack of 25 pictures are given here as version 11 words them, by its specs, and were not sent again. The state's palette starts with the Show's own two colours, which change with the moment, before the presets a client stores.

An answer repeats its command with every field, so `…` stands for what was shown before: `"Command":…` for the form of a function, `"ScreenPresets":…` for the presets as they were stored. An answer longer than a line goes on in the lines below it:

```json
GetApi {}
→ 200 {"ReturnValue":{"Version":11,"WebSocketMessages":["stage.subscribe","stage.unsubscribe","stage.setScreenDrawings"]}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":2.8666666701436041,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":6.1155555629730225,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":0.068478167057037354,"G":0.49102085828781128,"B":1}},{"Name":"Accent","Color":{"R":0.1441284716129303,"G":0.015996292233467102,"B":1}}],"ScreenPresets":[],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
SetTransport {"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}}
→ 200 {"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}}
SetView {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}
→ 200 {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}
SetShow {"Command":{"Clock":{"Act":{"Act":4}},"Palette":{"Primary":{"Primary":{"R":1,"G":0.1,"B":0.05}}}}}
→ 200 {"Command":{"Clock":{"Seconds":{},"Tempo":{},"Beat":{},"Pulse":{},"Bar":{},"Phrase":{},"PhraseBeat":{},"Act":{"Act":4}},"Palette":{"Primary":{"Primary":{"Preset":"","R":1,"G":0.10000000000000001,"B":0.050000000000000003}},"Secondary":{}},"Cue":{"Cue":{"Focus":{},"Motif":{},"BackdropLevel":{},"Laser":{},"Gel":{}},"Level":{},"Beat":{}},"Screens":{"Look":{},"Motif":{},"MotifLevel":{},"BackdropLevel":{},"WallLevel":{},"Primary":{},"Secondary":{}},"Effects":{"Flames":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"Sparks":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"FlameLevel":{},"Jets":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"JetMask":{},"SmokeColumns":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"SmokeBed":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},
  "Confetti":{"bIsRunning":{},"StartSeconds":{},"DurationSeconds":{},"Elapsed":{}},"ConfettiPieces":{}},"bAreBafflesFlownIn":{}},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetColorPresets {"Command":{"Presets":[{"Name":"House red","Color":{"R":1,"G":0.1,"B":0.05}}]}}
→ 200 {"Command":{"Presets":[{"Name":"House red","Color":{"R":1,"G":0.10000000000000001,"B":0.050000000000000003}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreenPresets {"Command":{"Presets":[{"Name":"House rings","Layers":[{"Name":"Curtains","Generator":"Aurora","Level":{"Values":[0.4]}},{"Name":"Rings","Generator":"Rings","Count":{"Values":[6]},"Blend":{"Blend":"Screen"}}]}]}}
→ 200 {"Command":{"Presets":[{"Name":"House rings","Layers":[{"Name":"Curtains","Generator":"Aurora","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},
  "Level":{"Values":[0.40000000000000002],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},{"Name":"Rings","Generator":"Rings","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[6],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{"Blend":"Screen"},
  "Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}]}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Rails"},"Index":{"Index":3},"Parameters":{"Pan":{"Values":[30]},"Tilt":{"Values":[45]},"Dimmer":{"Values":[1]}}}]}}
→ 200 {"Command":{"Fixtures":[{"Id":{},"Group":{"Group":"Rails"},"Index":{"Index":3},"Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Parameters":{"Pan":{"Values":[30],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Tilt":{"Values":[45],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"MoveSpeed":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Dimmer":{"Values":[1],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Shutter":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"ShutterMode":{},
  "StrobeRate":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Cyan":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Magenta":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Yellow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Color":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Cto":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"ColorWheel":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Zoom":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"FocusDistance":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Iris":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"LightFrost":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"HeavyFrost":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RotatingGobo":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RotatingGoboAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RotatingGoboSpeed":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"StaticGobo":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"StaticGoboSpeed":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"AnimationWheel":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"AnimationWheelSpeed":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Prism":{},"PrismAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "PrismSpeed":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Framing":[],"FramingRotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetTrusses {"Command":{"Rails":[{"Index":3,"Parameters":{"Height":{"Height":12},"Tilt":{"Tilt":10}}}],"Flown":[]}}
→ 200 {"Command":{"Rails":[{"Index":3,"Parameters":{"Height":{"Height":12},"Tilt":{"Tilt":10},"Travel":{}}}],"Flown":[]}}
SetLasers {"Command":{"Lasers":[{"Index":1,"Parameters":{"Pattern":{"Pattern":"Circle"},"Level":{"Values":[0.5]}}}]}}
→ 200 {"Command":{"Lasers":[{"Index":1,"Bank":{},"Gap":{},"Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Parameters":{"Pattern":{"Pattern":"Circle"},"Beams":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Pan":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Tilt":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Height":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Roll":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Color":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Level":{"Values":[0.5],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}}]}}
SetStrobes {"Command":{"Strobes":[{"Row":{"Row":0},"Parameters":{"Mode":{"Mode":"Steady"},"Plates":{"Plates":0.3},"Color":{"Color":{"R":1,"G":0.1,"B":0}}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{"Row":0},"Column":{},"Parameters":{"Intensity":{},"Plates":{"Plates":0.29999999999999999},"Color":{"Color":{"Preset":"","R":1,"G":0.10000000000000001,"B":0}},"Segments":{},"Mode":{"Mode":"Steady"},"Rate":{},"FlashSeconds":{},"TailSeconds":{},"SpreadAlong":{},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetPixelLines {"Command":{"Lines":[{"Line":{"Line":3},"From":{"From":20},"To":{"To":40},"Parameters":{"Level":{"Level":0.2},"Color":{"Color":{"R":0,"G":0.4,"B":1}}}}]}}
→ 200 {"Command":{"Lines":[{"Line":{"Line":3},"From":{"From":20},"To":{"To":40},"Parameters":{"Level":{"Level":0.20000000000000001},"Color":{"Color":{"Preset":"","R":0,"G":0.40000000000000002,"B":1}},"SecondColor":{},"Source":{},"Length":{},"Spacing":{},"Speed":{},"Tail":{}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Curtains","Generator":"Aurora","Palette":[{"R":0.1,"G":0,"B":0.6},{"R":0,"G":1,"B":0.4}]}]}]}}
→ 200 {"Command":{"Uses":[{"Surfaces":"All","Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Preset":"","Layers":[{"Name":"Curtains","Generator":"Aurora","Palette":[{"Preset":"","R":0.10000000000000001,"G":0,"B":0.59999999999999998},{"Preset":"","R":0,"G":1,"B":0.40000000000000002}],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},
  "RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}],"Overrides":[],"Frame":"Canvas","Fit":"Fill","PhaseAcross":0,"bIsBackFlipped":true,"bIsResynced":false,"Crossing":{"Kind":"Cut","Beats":4,"Start":"Now"}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Preset":"House rings","Surfaces":"Wall","Overrides":[{"Name":"Rings","Count":{"Values":[12]}}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":16.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":34.666666666666664,"Act":4,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Programmer","ShowSource":"Programmer","FixturesSource":"Programmer","TrussesSource":"Programmer","LasersSource":"Programmer","StrobesSource":"Programmer","PixelLinesSource":"Programmer","ScreensSource":"Programmer","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.10000000149011612,"B":0.05000000074505806}},{"Name":"Accent","Color":{"R":0.0060488283634185791,"G":0.084376208484172821,"B":0.61049556732177734}},{"Name":"House red","Color":{"R":1,"G":0.10000000000000001,"B":0.050000000000000003}}],"ScreenPresets":[{"Name":"House rings","Layers":[{"Name":"Curtains",
  "Generator":"Aurora","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},"Level":{"Values":[0.40000000000000002],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}}},{"Name":"Rings","Generator":"Rings","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[6],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{"Blend":"Screen"},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}}}]}],"ScreenDrawings":[],"Screens":[{"Use":{"Surfaces":"All","Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Preset":"","Layers":[{"Name":"Curtains","Generator":"Aurora","Palette":[{"Preset":"","R":0.10000000000000001,"G":0,"B":0.59999999999999998},{"Preset":"","R":0,"G":1,"B":0.40000000000000002}],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},
  "Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},
  "RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}],"Overrides":[],"Frame":"Canvas","Fit":"Fill","PhaseAcross":0,"bIsBackFlipped":true,"bIsResynced":false,"Crossing":{"Kind":"Cut","Beats":4,"Start":"Now"}},"Crossed":1},{"Use":{"Surfaces":"Wall","Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Preset":"House rings","Layers":[],"Overrides":[{"Name":"Rings","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[12],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}],"Frame":"Canvas","Fit":"Fill","PhaseAcross":0,"bIsBackFlipped":true,"bIsResynced":false,"Crossing":{"Kind":"Cut","Beats":4,"Start":"Now"}},"Crossed":1}],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
RemoveScreenPresets {"Command":{"Names":["House rings"]}}
→ 200 {"Command":{"Names":["House rings"]}}
SetScreenPresets {"Command":{"Presets":[{"Name":"House rings","Layers":[{"Name":"Curtains","Generator":"Aurora","Level":{"Values":[0.4]}},{"Name":"Rings","Generator":"Rings","Count":{"Values":[6]},"Blend":{"Blend":"Screen"}}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Rails"},"Parameters":{"Dimmer":{"Values":[1]},"Color":{"Values":[{"Preset":"House red"}]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
RemoveColorPresets {"Command":{"Names":["House red"]}}
→ 200 {"Command":{"Names":["House red"]}}
Release {"Command":{"Channels":["Fixtures"]}}
→ 200 {"Command":{"Channels":["Fixtures"]}}
Release {"Command":{"Channels":["Fixtures"]}}
→ 200 {"Command":{"Channels":["Fixtures"]}}
NextAct {"Command":{}}
→ 200 {"Command":{}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetLasers {"Command":{"Lasers":[{"Index":1,"Parameters":{"Pattern":{"Pattern":"Line"},"Beams":{"Values":[5]},"Width":{"Values":[30]},"Tilt":{"Values":[-8]},"Color":{"Values":[{"R":0,"G":1,"B":0}]},"Level":{"Values":[1]}}}]}}
→ 200 {"Command":…}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetView {"Command":{"View":"Crane"}}
→ 200 {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1}}
SetTransport {"Command":{"Seconds":47.4,"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":47.399999999999999,"bIsPlaying":false,"Rate":1}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetView {"Command":{"View":"Floor"}}
→ 200 {"Command":{"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1}}
SetTransport {"Command":{"Seconds":9.4,"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":9.4000000000000004,"bIsPlaying":false,"Rate":1}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"RearTruss"},"Index":{"Index":40},"Parameters":{"Tilt":{"Values":[15]},"Dimmer":{"Values":[1]},"Zoom":{"Values":[14]},"RotatingGobo":{"Values":[3]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"RearTruss"},"Parameters":{"Dimmer":{"Values":[1]},"Color":{"Values":[{"R":1,"G":0,"B":0},{"R":0,"G":0.2,"B":1}]}},"Selection":{"Groups":2}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"FlownFront"},"Parameters":{"Dimmer":{"Values":[1]},"Tilt":{"Values":[20,60],"Swing":{"Beats":8,"Steps":[{"Value":-10},{"Value":10}]}}},"Selection":{"Wings":2}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Mode":{"Mode":"Flash"},"Intensity":{"Intensity":0.4},"Rate":{"Rate":0.5},"FlashSeconds":{"FlashSeconds":0.1},"TailSeconds":{"TailSeconds":0.25},"SpreadAlong":{"SpreadAlong":4}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{},"Column":{},"Parameters":{"Intensity":{"Intensity":0.40000000000000002},"Plates":{},"Color":{},"Segments":{},"Mode":{"Mode":"Flash"},"Rate":{"Rate":0.5},"FlashSeconds":{"FlashSeconds":0.10000000000000001},"TailSeconds":{"TailSeconds":0.25},"SpreadAlong":{"SpreadAlong":4},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"RearTruss"},"Parameters":{"Dimmer":{"Values":[1]},"Color":{"Phaser":{"Beats":4,"Phases":[0,360],"Steps":[{"Value":{"R":1,"G":0,"B":0},"Transition":0},{"Value":{"R":0,"G":0.2,"B":1},"Transition":0}]}}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"SomeHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetShow {"Command":{"Effects":{"Flames":{"StartSeconds":{"StartSeconds":61.25},"DurationSeconds":{"DurationSeconds":1.9}}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetTrusses {"Command":{"Rails":[],"Flown":[{"Index":0,"Parameters":{"Height":{"Height":14},"Tilt":{"Tilt":10},"Travel":{"Travel":0.2}}}]}}
→ 200 {"Command":{"Rails":[],"Flown":[{"Index":0,"Parameters":{"Height":{"Height":14},"Tilt":{"Tilt":10},"Travel":{"Travel":0.20000000000000001}}}]}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetShow {"Command":{"Clock":{"Tempo":{"Tempo":124},"Beat":{"Beat":32.5}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetLasers {"Command":{"Lasers":[{"Bank":{"Bank":"Low"},"Parameters":{"Level":{"Values":[0]}}},{"Bank":{"Bank":"Wing"},"Parameters":{"Level":{"Values":[0]}}},{"Bank":{"Bank":"Upper"},"Parameters":{"Level":{"Values":[0]}}},{"Bank":{"Bank":"Gaps"},"Parameters":{"Level":{"Values":[0]}}},{"Index":0,"Parameters":{"Pattern":{"Pattern":"Line"},"Width":{"Values":[30]},"Tilt":{"Values":[-8]},"Level":{"Values":[1]},"Beams":{"Values":[5]},"Color":{"Values":[{"R":1,"G":0,"B":0}]}}},{"Index":1,"Parameters":{"Pattern":{"Pattern":"Line"},"Width":{"Values":[30]},"Tilt":{"Values":[-8]},"Level":{"Values":[1]},"Beams":{"Values":[5]},"Color":{"Values":[{"R":0,"G":1,"B":0}]}}}]}}
→ 200 {"Command":…}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Rails"},"Parameters":{"Dimmer":{"Values":[1]},"Color":{"Values":[{"R":1,"G":0,"B":0},{"R":0,"G":0.2,"B":1}]}},"Selection":{"Order":"Lines"}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"RearTruss"},"Index":{"Index":40},"Parameters":{"Pan":{"Values":[0]},"Tilt":{"Values":[15]},"Zoom":{"Values":[14]},"FocusDistance":{"Values":[17]},"Dimmer":{"Values":[1]},"Shutter":{"Values":[1]},"RotatingGobo":{"Values":[3]},"RotatingGoboAngle":{"Values":[30]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"FlownFront"},"Parameters":{"Dimmer":{"Values":[1]},"Pan":{"Values":[-60,0]},"Tilt":{"Values":[40]}},"Selection":{"Wings":2,"bIsPanMirrored":true}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Rails"},"Parameters":{"Dimmer":{"Values":[1]},"Zoom":{"Values":[10]},"Color":{"Values":[{"R":1,"G":0,"B":0}]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetPixelLines {"Command":{"Lines":[{"Parameters":{"Source":{"Source":"Runner"},"Level":{"Level":0.2},"Color":{"Color":{"R":0,"G":0.4,"B":1}},"SecondColor":{"SecondColor":{"R":0,"G":0,"B":0}},"Length":{"Length":8},"Spacing":{"Spacing":24},"Speed":{"Speed":-25},"Tail":{"Tail":0.7}}}]}}
→ 200 {"Command":{"Lines":[{"Line":{},"From":{},"To":{},"Parameters":{"Level":{"Level":0.20000000000000001},"Color":{"Color":{"Preset":"","R":0,"G":0.40000000000000002,"B":1}},"SecondColor":{"SecondColor":{"Preset":"","R":0,"G":0,"B":0}},"Source":{"Source":"Runner"},"Length":{"Length":8},"Spacing":{"Spacing":24},"Speed":{"Speed":-25},"Tail":{"Tail":0.69999999999999996}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"FlownFront"},"Parameters":{"Dimmer":{"Phaser":{"Beats":8,"Phases":[0,360],"Steps":[{"Value":1},{"Value":0.1}]}}},"Selection":{"Wings":2}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFlashes {"Command":{"bAreSoftened":{"bAreSoftened":true}}}
→ 200 {"Command":{"bAreSoftened":{"bAreSoftened":true},"bIsWarningGiven":{}}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Mode":{"Mode":"Flash"},"Intensity":{"Intensity":1},"Rate":{"Rate":0},"FlashSeconds":{"FlashSeconds":0.05},"TailSeconds":{"TailSeconds":0.2}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{},"Column":{},"Parameters":{"Intensity":{"Intensity":1},"Plates":{},"Color":{},"Segments":{},"Mode":{"Mode":"Flash"},"Rate":{"Rate":0},"FlashSeconds":{"FlashSeconds":0.050000000000000003},"TailSeconds":{"TailSeconds":0.20000000000000001},"SpreadAlong":{},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Mode":{"Mode":"Flash"},"Intensity":{"Intensity":1},"Rate":{"Rate":3},"FlashSeconds":{"FlashSeconds":0.05}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{},"Column":{},"Parameters":{"Intensity":{"Intensity":1},"Plates":{},"Color":{},"Segments":{},"Mode":{"Mode":"Flash"},"Rate":{"Rate":3},"FlashSeconds":{"FlashSeconds":0.050000000000000003},"TailSeconds":{},"SpreadAlong":{},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFixtures {"Command":{"Fixtures":[{"Id":{"Id":27},"Parameters":{"Dimmer":{"Values":[0.5]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
PUT /remote/object/property {"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","propertyName":"Seconds","access":"READ_ACCESS"}
→ 200 {"Seconds":9.4000000000000004}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFlashes {"Command":{"bAreSoftened":{"bAreSoftened":true},"bIsWarningGiven":{"bIsWarningGiven":true}}}
→ 200 {"Command":{"bAreSoftened":{"bAreSoftened":true},"bIsWarningGiven":{"bIsWarningGiven":true}}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Star","Generator":"Polygon","Scale":{"Values":[1],"Swing":{"Beats":8,"Steps":[{"Value":-0.3},{"Value":0.3}]}}}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Clouds","Generator":"Smoke"}],"Crossing":{"Kind":"Cross","Beats":8,"Start":"Bar"}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Curtains","Generator":"Aurora","Level":{"Values":[0.4]}},{"Name":"Rings","Generator":"Rings","Count":{"Values":[6]},"Blend":{"Blend":"Screen"}}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetShow {"Command":{"Screens":{"Look":{"Look":"Rings"},"Motif":{"Motif":"Ripple"},"MotifLevel":{"MotifLevel":0.8},"BackdropLevel":{"BackdropLevel":0.3}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Flash","Generator":"Flash","Beats":{"Beats":8}}],"Surfaces":"Battens","Selection":{"Order":"Cells"},"Frame":"Panel","PhaseAcross":270}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Rings","Generator":"Rings","Effects":[{"Kind":"Glitch","Beats":{"Beats":2},"Angle":{"Values":[45]}}]}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Stars","Generator":"Starfield","Effects":[{"Kind":"Twirl","Amount":{"Values":[180]},"Size":{"Values":[3]}},{"Kind":"Split","Size":{"Values":[0.08]}}]}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Grid","Generator":"FloorGrid","Effects":[{"Kind":"ZoomPulse"},{"Kind":"HueShift"}]},{"Name":"Chase","Generator":"PanelChase"}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Rails"},"Parameters":{"ShutterMode":{"ShutterMode":"RandomStrobe"}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
GetState {}
→ 200 {"ReturnValue":{"Seconds":9.4000000000000004,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":20.053333333333335,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Programmer","ShowSource":"Playback","FixturesSource":"Programmer","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Programmer","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":6,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":true,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":0.068478167057037354,"G":0.49102085828781128,"B":1}},{"Name":"Accent","Color":{"R":0.1441284716129303,"G":0.015996292233467102,"B":1}}],"ScreenPresets":…,"ScreenDrawings":[],"Screens":[{"Use":{"Surfaces":"All","Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,
  "bIsPanMirrored":false,"bIsTiltMirrored":false},"Preset":"","Layers":[{"Name":"Grid","Generator":"FloorGrid","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},
  "Effects":[{"Kind":"ZoomPulse","Wet":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Amount":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Angle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Size":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Beats":{}},{"Kind":"HueShift","Wet":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Amount":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Angle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Size":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Beats":{}}],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},{"Name":"Chase","Generator":"PanelChase","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},
  "Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}],"Overrides":[],"Frame":"Canvas","Fit":"Fill","PhaseAcross":0,"bIsBackFlipped":true,"bIsResynced":false,"Crossing":{"Kind":"Cut","Beats":4,"Start":"Now"}},"Crossed":1}],"bAreScreensHeldBack":true,"HeadsWithoutImage":0}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetShow {"Command":{"Clock":{"Act":{"Act":4}},"Palette":{"Primary":{"Primary":{"R":1,"G":0.1,"B":0.05}}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Rails"},"Index":{"Index":3},"Parameters":{"Pan":{"Values":[30]},"Tilt":{"Values":[45]},"Dimmer":{"Values":[1]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetLasers {"Command":{"Lasers":[{"Index":1,"Parameters":{"Pattern":{"Pattern":"Circle"},"Level":{"Values":[0.5]}}}]}}
→ 200 {"Command":…}
SetStrobes {"Command":{"Strobes":[{"Row":{"Row":0},"Parameters":{"Intensity":{"Intensity":1},"Mode":{"Mode":"Flash"},"Rate":{"Rate":2},"FlashSeconds":{"FlashSeconds":0.04}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{"Row":0},"Column":{},"Parameters":{"Intensity":{"Intensity":1},"Plates":{},"Color":{},"Segments":{},"Mode":{"Mode":"Flash"},"Rate":{"Rate":2},"FlashSeconds":{"FlashSeconds":0.040000000000000001},"TailSeconds":{},"SpreadAlong":{},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetPixelLines {"Command":{"Lines":[{"Line":{"Line":3},"From":{"From":20},"To":{"To":40},"Parameters":{"Level":{"Level":0.2},"Color":{"Color":{"R":0,"G":0.4,"B":1}}}}]}}
→ 200 {"Command":{"Lines":[{"Line":{"Line":3},"From":{"From":20},"To":{"To":40},"Parameters":{"Level":{"Level":0.20000000000000001},"Color":{"Color":{"Preset":"","R":0,"G":0.40000000000000002,"B":1}},"SecondColor":{},"Source":{},"Length":{},"Spacing":{},"Speed":{},"Tail":{}}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetTrusses {"Command":{"Rails":[{"Index":3,"Parameters":{"Height":{"Height":12},"Tilt":{"Tilt":10}}}],"Flown":[]}}
→ 200 {"Command":{"Rails":[{"Index":3,"Parameters":{"Height":{"Height":12},"Tilt":{"Tilt":10},"Travel":{}}}],"Flown":[]}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetFlashes {"Command":{"bAreSoftened":{"bAreSoftened":false}}}
→ 200 {"Command":{"bAreSoftened":{"bAreSoftened":false},"bIsWarningGiven":{}}}
SetTransport {"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}}
→ 200 {"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}}
NextAct {"Command":{}}
→ 200 {"Command":{}}
SetView {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}
→ 200 {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}
PUT /remote/object/property {"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","propertyName":"Seconds","access":"READ_ACCESS"}
→ 200 {"Seconds":31.25}
SetFixtures {"Command":{"Fixtures":[{},{},{},{"Parameters":{"Pan":{"Values":[400]}}}]}}
→ 403 {"errorMessage":"Command.Fixtures[3].Parameters.Pan.Values[0] is 400, outside -270 to 270.","field":"Command.Fixtures[3].Parameters.Pan.Values[0]"}
SetFixtures {"Command":{"Fixtures":[{"Parameters":{"Dimmer":1}}]}}
→ 403 {"errorMessage":"Command.Fixtures[0].Parameters.Dimmer is a number, not an object.","field":"Command.Fixtures[0].Parameters.Dimmer"}
SetFixtures {"Command":{"Fixtures":[{"Group":"Rails","Parameters":{"Dimmer":{"Values":[1]}}}]}}
→ 403 {"errorMessage":"Command.Fixtures[0].Group is optional, so it is {} or {\"Group\": <value>}; a bare value is not read.","field":"Command.Fixtures[0].Group"}
SetFixtures {"Command":{"Fixtures":[{"Parameters":{"Dimmer":{"Dimmer":1}}}]}}
→ 403 {"errorMessage":"Command.Fixtures[0].Parameters.Dimmer.Dimmer is no field of PerihelionNumbers.","field":"Command.Fixtures[0].Parameters.Dimmer.Dimmer"}
SetView {"Command":{"View":"Balcony"}}
→ 403 {"errorMessage":"Command.View is no enumerator of EPerihelionView.","field":"Command.View"}
SetView {"Command":{"View":"Crane","Zoom":0.5}}
→ 403 {"errorMessage":"Command.Zoom is 0.5, outside 1 to 7.","field":"Command.Zoom"}
SetFixtures {"Command":{"Fixtures":[{},{"Group":{"Group":"Apron"},"Index":{"Index":55},"Parameters":{"Dimmer":{"Values":[1]}}}]}}
→ 403 {"errorMessage":"Command.Fixtures[1].Index is 55, past the last head of Apron, whose 55 heads are 0 to 54.","field":"Command.Fixtures[1].Index"}
K2_DestroyActor {}
→ 403 {"errorMessage":"K2_DestroyActor on /Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage is not a function of the stage actor; only the stage actor's own functions are called."}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Stars","Generator":"Starfield","Effects":[{"Kind":"Split","Amount":{"Values":[0.5]}}]}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers[0].Effects[0].Amount is not read by the effect Split.","field":"Command.Uses[0].Layers[0].Effects[0].Amount"}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Rings","Generator":"Rings","Effects":[{"Kind":"Echo","Count":{"Values":[8]}},{"Kind":"Glitch"}]},{"Name":"Plain","Generator":"Rings","Effects":[]}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers draws 25 pictures a texel with its overrides; a stack draws 24 at most: one for each layer, times its echoes, times three where a Split or a Glitch parts its colours, and times three where a Posterise cuts its light into steps. Take out a layer, an Echo, a Split, a Glitch or a Posterise, or lower the Count of an Echo.","field":"Command.Uses[0].Layers"}
SetScreens {"Command":{"Uses":[{"Preset":"Nobody stored this"}]}}
→ 403 {"errorMessage":"Command.Uses[0].Preset is Nobody stored this, and the desk holds no preset of that name.","field":"Command.Uses[0].Preset"}
SetScreens {"Command":{"Uses":[{"Surfaces":"Wall"}]}}
→ 403 {"errorMessage":"Command.Uses[0] shows nothing: it gives a Preset or Layers.","field":"Command.Uses[0]"}
PUT /remote/object/property {"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","propertyName":"bHidden","access":"READ_ACCESS"}
→ 403 {"errorMessage":"bHidden of /Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage is not the stage's state: only the stage actor's Seconds, View and ControlSource are read."}
PUT /remote/batch {"Requests":[]}
→ 403 {"errorMessage":"/remote/batch is not served: the stage answers /remote/info, /remote/object/call and reads of /remote/object/property."}
GetState {}, Origin: https://example.com
→ 401 {"errorMessage":"Client origin https://example.com does not respect the allowed origin set in Remote Control Settings."}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
```

The forecasts depend on what the room did in the seconds before. These requests followed one another within moments, and many of them changed the room's light, so a wash that came right after the strobes was told `SomeHeldBack`. A `SetFlashes` had softened the flashes before the strobes were asked for three a second, so there were none to hold back. On a stage that softens nothing the limit holds some back, as version 8 answered the same request a day before (26 December 2026):

```json
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Mode":{"Mode":"Flash"},"Intensity":{"Intensity":1},"Rate":{"Rate":3},"FlashSeconds":{"FlashSeconds":0.05}}}]}}
→ 200 {"Command":{"Strobes":[{"Index":{},"Row":{},"Column":{},"Parameters":{"Intensity":{"Intensity":1},"Plates":{},"Color":{},"Segments":{},"Mode":{"Mode":"Flash"},"Rate":{"Rate":3},"FlashSeconds":{"FlashSeconds":0.050000000000000003},"TailSeconds":{},"SpreadAlong":{},"SpreadAcross":{},"Density":{}}}]},"ReturnValue":{"FlashForecast":"SomeHeldBack"}}
```

Then a subscriber received the first push, whose `Extent` is `Whole`, and after it only what changed. The limit still counted the light of the requests before, so `FlashesHeldBack` rose as the show played on. A push came every tenth of a second:

```json
→ {"MessageName":"stage.subscribe","Parameters":{}}
← {"Type":"StageStateChanged","Extent":"Whole","State":{"Seconds":31.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":66.666666666666671,"Act":2,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":10,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.049706578254699707,"B":0.009721219539642334}},{"Name":"Accent","Color":{"R":0.45641103386878967,"G":0.0012141093611717224,"B":0.048171818256378174}}],"ScreenPresets":[{"Name":"House rings","Layers":[{"Name":"Curtains","Generator":"Aurora","Level":{"Values":[0.40000000000000002],
  "bIsStepped":false,"Phaser":{"Beats":4},"Swing":{"Beats":4}}},{"Name":"Rings","Generator":"Rings","Count":{"Values":[6],"Phaser":{"Beats":4}},"Blend":{"Blend":"Screen"}}]}],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":true,"HeadsWithoutImage":0}}
→ {"MessageName":"http","Parameters":{"RequestId":1,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetTransport","parameters":{"Command":{"Seconds":46.25,"bIsPlaying":true,"Rate":1}},"generateTransaction":false}}}
← {"RequestId":1,"ResponseCode":200,"ResponseBody":{"Command":{"Seconds":46.25,"bIsPlaying":true,"Rate":1}}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Seconds":46.283333335071802,"bIsPlaying":true,"Beat":98.737777781486514,"Act":3,"FlashesHeldBack":11,"ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.43415364623069763,"B":0.088655583560466766}},{"Name":"Accent","Color":{"R":0.88792312145233154,"G":0.010960092768073082,"B":0.059511236846446991}}]}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Seconds":46.383333340287209,"Beat":98.951111125946042,"FlashesHeldBack":12}}
→ {"MessageName":"http","Parameters":{"RequestId":2,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetView","parameters":{"Command":{"View":"Crane","Zoom":0.5}},"generateTransaction":false}}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Seconds":46.483333345502615,"Beat":99.164444470405584,"FlashesHeldBack":13}}
← {"RequestId":2,"ResponseCode":403,"ResponseBody":{"errorMessage":"Command.Zoom is 0.5, outside 1 to 7.","field":"Command.Zoom"}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Seconds":46.583333350718021,"Beat":99.377777814865112}}
→ {"MessageName":"batch","Parameters":{"Requests":[{"MessageName":"http","Parameters":{"RequestId":3,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetView","parameters":{"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}},"generateTransaction":false}}},{"MessageName":"http","Parameters":{"RequestId":4,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetTransport","parameters":{"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}},"generateTransaction":false}}}]}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Seconds":46.683333355933428,"Beat":99.59111115932464,"FlashesHeldBack":14}}
← {"RequestId":3,"ResponseCode":200,"ResponseBody":{"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}}
← {"RequestId":4,"ResponseCode":200,"ResponseBody":{"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Seconds":16.25,"bIsPlaying":false,"Beat":34.666666666666664,"Act":1,"ColorPresets":[{"Name":"Key","Color":{"R":0.017641954123973846,"G":0.85499262809753418,"B":0.61720657348632812}},{"Name":"Accent","Color":{"R":0.0060488283634185791,"G":0.084376208484172821,"B":0.61049556732177734}}],"bAreScreensHeldBack":false}}
→ {"MessageName":"http","Parameters":{"RequestId":5,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetScreens","parameters":{"Command":{"Uses":[{"Layers":[{"Name":"Curtains","Generator":"Aurora"}]}]}},"generateTransaction":false}}}
← {"RequestId":5,"ResponseCode":200,"ResponseBody":{"Command":{"Uses":[{"Surfaces":"All","Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Preset":"","Layers":[{"Name":"Curtains","Generator":"Aurora","Palette":[],"PaletteShift":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Beats":{},"Phase":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Direction":{},"Curve":{},"Count":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Detail":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Seed":{},"Density":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Width":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Softness":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Glow":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Distortion":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"First":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Second":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Contrast":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},
  "Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"bIsMirroredAcross":{},"bIsMirroredUp":{},"RepeatAcross":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"RepeatUp":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},
  "Segments":{"Values":[],"Phaser":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],
  "Drawing":"","Paint":{},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Elements":[],
  "Mask":{"Drawing":"","bIsInverted":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionAcross":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"PositionUp":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Scale":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Stretch":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "Rotation":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Effects":[],"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"DrawOrder":{},"Trace":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Outline":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Fill":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Reveal":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},
  "RevealKind":{},"RevealAngle":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},
  "Blend":{},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}],"Overrides":[],"Frame":"Canvas","Fit":"Fill","PhaseAcross":0,"bIsBackFlipped":true,"bIsResynced":false,"Crossing":{"Kind":"Cut","Beats":4,"Start":"Now"}}]},"ReturnValue":{"FlashForecast":"NoneHeldBack"}}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"ControlSource":"Programmer","ScreensSource":"Programmer","Screens":[{"Use":{"Surfaces":"All","Selection":{"Order":"Heads","Every":1,"Offset":0,"Blocks":1,"Wings":1,"Groups":0,"bIsPanMirrored":false,"bIsTiltMirrored":false},"Layers":[{"Name":"Curtains","Generator":"Aurora"}],"Frame":"Canvas","Fit":"Fill","PhaseAcross":0,"bIsBackFlipped":true,"bIsResynced":false,"Crossing":{"Kind":"Cut","Beats":4,"Start":"Now"}},"Crossed":1}]}}
→ {"MessageName":"stage.unsubscribe","Parameters":{}}
```

The drawings came last: the lamp of the guide and the disc shown above, what is refused before one is stored and after it is removed, a text, which the stage does not take, and the lamp as the mask of a layer. In the state, `…` stands for the fields that show nothing of the drawings:

```json
SetTransport {"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}}
→ 200 {"Command":{"Seconds":16.25,"bIsPlaying":false,"Rate":1}}
SetView {"Command":{"View":"Floor"}}
→ 200 {"Command":{"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Generator":"Drawing","Name":"Logo","Drawing":"Lamp"}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers[0].Drawing is Lamp, and the desk holds no drawing of that name.","field":"Command.Uses[0].Layers[0].Drawing"}
SetScreenDrawings {"Command":{"Drawings":[{"Name":"Lamp","Svg":"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2' stroke-linecap='round'><g id='beam'><path d='M12 2.75 4.75 18.25'/><path d='M12 2.75 19.25 18.25'/></g><ellipse id='pool' cx='12' cy='18.25' rx='7.25' ry='2.75'/></svg>"}]}}
→ 200 {"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreenDrawings {"Command":{"Drawings":[{"Name":"Disc","Svg":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\">\n  <style>\n    .line { fill: none; stroke: #0af; stroke-width: 3; stroke-linecap: round }\n  </style>\n  <defs>\n    <radialGradient id=\"glow\">\n      <stop offset=\"0\" stop-color=\"white\" />\n      <stop offset=\"1\" stop-color=\"#0af\" stop-opacity=\"0\" />\n    </radialGradient>\n  </defs>\n  <circle id=\"disc\" cx=\"32\" cy=\"32\" r=\"20\" fill=\"url(#glow)\" />\n  <g id=\"ring\" transform=\"rotate(-90 32 32)\">\n    <circle class=\"line\" cx=\"32\" cy=\"32\" r=\"28\" stroke-dasharray=\"12 10\" />\n  </g>\n</svg>\n"}]}}
→ 200 {"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Logo","Generator":"Drawing","Drawing":"Lamp","Glow":{"Values":[0.5]}}],"Surfaces":"Wall"}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"SomeHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Logo","Generator":"Drawing","Drawing":"Lamp","Draw":{"Phaser":{"Beats":8,"Steps":[{"Value":0},{"Value":1}]}},"DrawOrder":{"DrawOrder":"InTurn"}}],"Surfaces":"Wall"}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Logo","Generator":"Drawing","Drawing":"Lamp","Elements":[{"Id":"beam","Level":{"Values":[0.3]}},{"Id":"pool","Color":{"Color":{"R":1,"G":0.4,"B":0}}}]}],"Surfaces":"Wall"}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
GetState {}
→ 200 {"ReturnValue":{…,"ScreenDrawings":[{"Name":"Lamp","Elements":["beam","pool"]},{"Name":"Disc","Elements":["disc","ring"]}],"Screens":[{"Use":{…,"Layers":[{"Name":"Logo","Generator":"Drawing",…,"Drawing":"Lamp",…,
  "Elements":[{"Id":"beam","Color":{},"Level":{"Values":[0.29999999999999999],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}},{"Id":"pool","Color":{"Color":{"Preset":"","R":1,"G":0.40000000000000002,"B":0}},"Level":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}},"Draw":{"Values":[],"bIsStepped":false,"Phaser":{"Steps":[],"Beats":4,"Phases":[]},"Swing":{"Steps":[],"Beats":4,"Phases":[]}}}],…}],…},"Crossed":1}],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Generator":"Drawing","Name":"Logo","Drawing":"Disc"}]}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Generator":"Drawing","Name":"Logo"}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers[0] gives no Drawing to show: it names one that SetScreenDrawings stored.","field":"Command.Uses[0].Layers[0]"}
SetScreenDrawings {"Command":{"Drawings":[{"Name":"Lamp","Svg":"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>\n<g>\n<rect width='24' height='24'/>\n</g>\n<text id='t'>Lamp</text>\n</svg>"}]}}
→ 403 {"errorMessage":"Command.Drawings[0].Svg is refused at line 5, <text> \"t\": text is not taken, since the stage has no fonts; convert the lettering to outlines.","field":"Command.Drawings[0].Svg"}
RemoveScreenDrawings {"Command":{"Names":["Lamp"]}}
→ 200 {"Command":{"Names":["Lamp"]}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Generator":"Drawing","Name":"Logo","Drawing":"Lamp"}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers[0].Drawing is Lamp, and the desk holds no drawing of that name.","field":"Command.Uses[0].Layers[0].Drawing"}
SetScreens {"Command":{"Uses":[{"Layers":[{"Generator":"Plasma","Name":"Haze","Mask":{"Drawing":"Lamp"}}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers[0].Mask.Drawing is Lamp, and the desk holds no drawing of that name.","field":"Command.Uses[0].Layers[0].Mask.Drawing"}
SetScreenDrawings {"Command":{"Drawings":[{"Name":"Lamp","Svg":"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2' stroke-linecap='round'><g id='beam'><path d='M12 2.75 4.75 18.25'/><path d='M12 2.75 19.25 18.25'/></g><ellipse id='pool' cx='12' cy='18.25' rx='7.25' ry='2.75'/></svg>"}]}}
→ 200 {"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Curtains","Generator":"Aurora","Level":{"Values":[0.1]}},{"Name":"Haze","Generator":"Plasma","Palette":[{"R":1,"G":0.25,"B":0.05},{"R":1,"G":0.05,"B":0.6}],"Width":{"Values":[1]},"Contrast":{"Values":[0.3]},"Mask":{"Drawing":"Lamp"}}],"Surfaces":"Wall"}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Name":"Haze","Generator":"Plasma","Palette":[{"R":1,"G":0.25,"B":0.05},{"R":1,"G":0.05,"B":0.6}],"Width":{"Values":[1]},"Contrast":{"Values":[0.3]},"Mask":{"Drawing":"Lamp","bIsInverted":{"bIsInverted":true},"Scale":{"Phaser":{"Beats":2,"Steps":[{"Value":0.9},{"Value":1.1}]}},"Effects":[{"Kind":"Glitch","Amount":{"Values":[0.15]}}]}}],"Surfaces":"Wall"}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetScreens {"Command":{"Uses":[{"Layers":[{"Generator":"Plasma","Name":"Haze","Mask":{"Level":{"Values":[0.5]}}}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers[0].Mask gives no Drawing to mask with: it names one that SetScreenDrawings stored.","field":"Command.Uses[0].Layers[0].Mask"}
SetScreens {"Command":{"Uses":[{"Layers":[{"Generator":"Plasma","Name":"Haze","Mask":{"Drawing":"Lamp","Effects":[{"Kind":"HueShift"}]}}]}]}}
→ 403 {"errorMessage":"Command.Uses[0].Layers[0].Mask.Effects[0].Kind is HueShift, which works on colours or light, and a mask has neither. It takes Pixelate, Twirl, Warp, Glitch, ZoomPulse and Echo.","field":"Command.Uses[0].Layers[0].Mask.Effects[0].Kind"}
RemoveScreenDrawings {"Command":{"Names":["Lamp"]}}
→ 200 {"Command":{"Names":["Lamp"]}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
```

Over the WebSocket a drawing is stored by its own message, since an `http` message is answered at once:

```json
→ {"MessageName":"stage.setScreenDrawings","Parameters":{"Body":{"functionName":"SetScreenDrawings","generateTransaction":false,"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","parameters":{"Command":{"Drawings":[{"Name":"Lamp","Svg":"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2' stroke-linecap='round'><g id='beam'><path d='M12 2.75 4.75 18.25'/><path d='M12 2.75 19.25 18.25'/></g><ellipse id='pool' cx='12' cy='18.25' rx='7.25' ry='2.75'/></svg>"}]}}},"RequestId":101,"URL":"/remote/object/call","Verb":"PUT"}}
← {"RequestId":101,"ResponseCode":200,"ResponseBody":{"ReturnValue":{"FlashForecast":"NoneHeldBack"}}}
→ {"MessageName":"http","Parameters":{"Body":{"functionName":"SetScreenDrawings","generateTransaction":false,"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","parameters":{"Command":{"Drawings":[{"Name":"Lamp","Svg":"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='2' stroke-linecap='round'><g id='beam'><path d='M12 2.75 4.75 18.25'/><path d='M12 2.75 19.25 18.25'/></g><ellipse id='pool' cx='12' cy='18.25' rx='7.25' ry='2.75'/></svg>"}]}}},"RequestId":102,"URL":"/remote/object/call","Verb":"PUT"}}
← {"RequestId":102,"ResponseCode":403,"ResponseBody":{"errorMessage":"An http message is answered at once, and drawings take a while to build: send this call as a stage.setScreenDrawings message, with the same Parameters."}}
```

### A session with the Opening

Real requests and answers, but for one answer named below, sent from Node to a game started with `npm run unreal:game -- --warned` (Unreal 5.9.0, 28 December 2026), in one run. Version 12 adds `StartShow` and `SkipOpening`, and `Phase` and `OpeningSecondsLeft` at the head of the state, and has `SetTransport` take `Seconds` and `Rate` as optional fields. The stage of this session was built before those of version 10 and 11 were joined with it, so the answer to `GetApi` is given here as version 12 words it and was not sent again. An announcement is asked for by its ID alone, so a path is refused. The state says the Opening's time left as it runs, and skipping leaves less than a second of it, which plays out before the Show's first beat. The state's other fields are written as `…` where the answer before has them:

```json
GetApi {}
→ 200 {"ReturnValue":{"Version":12,"WebSocketMessages":["stage.subscribe","stage.unsubscribe","stage.setScreenDrawings"]}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":5.1292066492140291,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":10.942307518323263,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":0.068478167057037354,"G":0.49102085828781128,"B":1}},{"Name":"Accent","Color":{"R":0.1441284716129303,"G":0.015996292233467102,"B":1}}],"ScreenPresets":[],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
StartShow {"Command":{"Artist":{"Artist":"Nova Kestrel"},"bHasOpening":true}}
→ 200 {"Command":{"bHasOpening":true,"Artist":{"Artist":"Nova Kestrel"},"Announcement":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Opening","OpeningSecondsLeft":23.142313454300165,"Seconds":0,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":0,"Act":0,…,"ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.45078578591346741,"B":0.063010014593601227}},{"Name":"Accent","Color":{"R":0.53947949409484863,"G":0.031896032392978668,"B":0.0030352699104696512}}],…}}
SkipOpening {"Command":{}}
→ 200 {"Command":{}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":0.67593083754182004,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":1.4419857867558827,"Act":0,…}}
SkipOpening {"Command":{}}
→ 200 {"Command":{}}
StartShow {"Command":{"Artist":{"Artist":"初音ミク"},"Announcement":{"Announcement":"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}}}
→ 200 {"Command":{"bHasOpening":true,"Artist":{"Artist":"初音ミク"},"Announcement":{"Announcement":"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}}}
StartShow {"Command":{"Announcement":{"Announcement":"/Users/ada/voice.wav"}}}
→ 403 {"errorMessage":"Command.Announcement is no ID: 64 digits, 0 to 9 and a to f.","field":"Command.Announcement"}
StartShow {"Command":{"Artist":{"Artist":""}}}
→ 403 {"errorMessage":"Command.Artist holds 0 characters; it takes 1 to 120.","field":"Command.Artist"}
StartShow {"Command":{"Artist":"Nova Kestrel"}}
→ 403 {"errorMessage":"Command.Artist is optional, so it is {} or {\"Artist\": <value>}; a bare value is not read.","field":"Command.Artist"}
StartShow {"Command":{"Seconds":4}}
→ 403 {"errorMessage":"Command.Seconds is no field of PerihelionShowStart.","field":"Command.Seconds"}
StartShow {"Command":{"bHasOpening":false}}
→ 200 {"Command":{"bHasOpening":false,"Artist":{},"Announcement":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":0.13399933278560638,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":0.2858652432759603,"Act":0,…}}
```

On the WebSocket, with the screen preset `House rings` stored, the Show held at 31.25 s and the View on the Crane:

```json
→ {"MessageName":"stage.subscribe","Parameters":{}}
← {"Type":"StageStateChanged","Extent":"Whole","State":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":31.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":66.666666666666671,"Act":2,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.049706578254699707,"B":0.009721219539642334}},{"Name":"Accent","Color":{"R":0.45641103386878967,"G":0.0012141093611717224,"B":0.048171818256378174}}],
  "ScreenPresets":[{"Name":"House rings","Layers":[{"Name":"Curtains","Generator":"Aurora","Level":{"Values":[0.40000000000000002],"bIsStepped":false,"Phaser":{"Beats":4},"Swing":{"Beats":4}}},{"Name":"Rings","Generator":"Rings","Count":{"Values":[6],"Phaser":{"Beats":4}},"Blend":{"Blend":"Screen"}}]}],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
→ {"MessageName":"http","Parameters":{"Body":{"functionName":"StartShow","generateTransaction":false,"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","parameters":{"Command":{"Artist":{"Artist":"Nova Kestrel"},"bHasOpening":true}}},"RequestId":1,"URL":"/remote/object/call","Verb":"PUT"}}
← {"RequestId":1,"ResponseCode":200,"ResponseBody":{"Command":{"bHasOpening":true,"Artist":{"Artist":"Nova Kestrel"},"Announcement":{}}}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Phase":"Opening","OpeningSecondsLeft":26.094946622848511,"Seconds":0,"bIsPlaying":true,"Beat":0,"Act":0,"ColorPresets":[{"Name":"Key","Color":{"R":1,"G":0.45078578591346741,"B":0.063010014593601227}},{"Name":"Accent","Color":{"R":0.53947949409484863,"G":0.031896032392978668,"B":0.0030352699104696512}}]}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"OpeningSecondsLeft":25.93571337684989}}
…
→ {"MessageName":"http","Parameters":{"Body":{"functionName":"SkipOpening","generateTransaction":false,"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","parameters":{"Command":{}}},"RequestId":2,"URL":"/remote/object/call","Verb":"PUT"}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"OpeningSecondsLeft":25.24094308540225}}
← {"RequestId":2,"ResponseCode":200,"ResponseBody":{"Command":{}}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"OpeningSecondsLeft":0.74677329659461833}}
…
← {"Type":"StageStateChanged","Extent":"Changes","State":{"OpeningSecondsLeft":0.095667877793310652}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":0.045068161934615603,"Beat":0.096145412127179947,"ColorPresets":[{"Name":"Key","Color":{"R":0.068478167057037354,"G":0.49102085828781128,"B":1}},{"Name":"Accent","Color":{"R":0.1441284716129303,"G":0.015996292233467102,"B":1}}]}}
← {"Type":"StageStateChanged","Extent":"Changes","State":{"Seconds":0.18524757996201657,"Beat":0.39519483725230203}}
```

### A session with the transport's optional fields

Real requests and answers of a stage of version 12, sent from Node to a game started with `npm run unreal:game -- --warned --resolution 1280x720` (Unreal 5.9.0, 29 December 2026), in one run: every `SetTransport` the guides and the landing page show, in the form version 12 gives it, with `Seconds` and `Rate` as optional fields. A field that is left out keeps what it had, and the answer shows it as `{}`. A bare value is refused, as is a field the transport does not have. A rate of 0 is taken and stands until another is sent, so the Show that is told to play after it does not move. The state's other fields are written as `…` where the answer before has them:

```json
GetApi {}
→ 200 {"ReturnValue":{"Version":12,"WebSocketMessages":["stage.subscribe","stage.unsubscribe","stage.setScreenDrawings"]}}
SetTransport {"Command":{"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":{},"bIsPlaying":false,"Rate":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":10.549860927462579,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":22.506369978586836,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,"ControlSource":"Playback","ShowSource":"Playback","FixturesSource":"Playback","TrussesSource":"Playback","LasersSource":"Playback","StrobesSource":"Playback","PixelLinesSource":"Playback","ScreensSource":"Playback","MostFlashesASecond":3,"MostFlashesInFiveSeconds":5,"FlashesHeldBack":0,"FlashForecast":"NoneHeldBack","bAreFlashesSoftened":false,"bIsFlashWarningGiven":true,"ColorPresets":[{"Name":"Key","Color":{"R":0.068478167057037354,"G":0.49102085828781128,"B":1}},{"Name":"Accent","Color":{"R":0.1441284716129303,"G":0.015996292233467102,"B":1}}],"ScreenPresets":[],"ScreenDrawings":[],"Screens":[],"bAreScreensHeldBack":false,"HeadsWithoutImage":0}}
SetTransport {"Command":{"Seconds":{"Seconds":16.25},"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":{"Seconds":16.25},"bIsPlaying":false,"Rate":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":16.25,"bIsPlaying":false,"Rate":1,"Tempo":128,"Beat":34.666666666666664,"Act":1,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,…}}
SetTransport {"Command":{"Seconds":{"Seconds":0},"bIsPlaying":true}}
→ 200 {"Command":{"Seconds":{"Seconds":0},"bIsPlaying":true,"Rate":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":1.0611199103295803,"bIsPlaying":true,"Rate":1,"Tempo":128,"Beat":2.2637224753697711,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,…}}
SetTransport {"Command":{"Seconds":{"Seconds":0},"bIsPlaying":true,"Rate":{"Rate":0.9375}}}
→ 200 {"Command":{"Seconds":{"Seconds":0},"bIsPlaying":true,"Rate":{"Rate":0.9375}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":1.0410686989780515,"bIsPlaying":true,"Rate":0.9375,"Tempo":120,"Beat":2.2209465578198433,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,…}}
SetTransport {"Command":{"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":{},"bIsPlaying":false,"Rate":{}}}
SetTransport {"Command":{"bIsPlaying":true}}
→ 200 {"Command":{"Seconds":{},"bIsPlaying":true,"Rate":{}}}
SetTransport {"Command":{"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":{},"bIsPlaying":false,"Rate":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":1.609349901555106,"bIsPlaying":false,"Rate":0.9375,"Tempo":120,"Beat":3.4332797899842262,"Act":0,"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1,…}}
SetTransport {"Command":{"Seconds":16.25}}
→ 403 {"errorMessage":"Command.Seconds is optional, so it is {} or {\"Seconds\": <value>}; a bare value is not read.","field":"Command.Seconds"}
SetTransport {"Command":{"Rate":1}}
→ 403 {"errorMessage":"Command.Rate is optional, so it is {} or {\"Rate\": <value>}; a bare value is not read.","field":"Command.Rate"}
SetTransport {"Command":{"Seconds":{"Seconds":90.5}}}
→ 200 {"Command":{"Seconds":{"Seconds":90.5},"bIsPlaying":true,"Rate":{}}}
SetTransport {"Command":{"Rate":{"Rate":0}}}
→ 200 {"Command":{"Seconds":{},"bIsPlaying":true,"Rate":{"Rate":0}}}
SetTransport {"Command":{"Speed":{"Speed":2}}}
→ 403 {"errorMessage":"Command.Speed is no field of PerihelionTransport.","field":"Command.Speed"}
SetView {"Command":{"View":"Floor"}}
→ 200 {"Command":{"View":"Floor","Yaw":0,"Pitch":0,"Zoom":1}}
SetTransport {"Command":{"Seconds":{"Seconds":9.4},"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":{"Seconds":9.4000000000000004},"bIsPlaying":false,"Rate":{}}}
SetView {"Command":{"View":"Crane"}}
→ 200 {"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1}}
SetTransport {"Command":{"Seconds":{"Seconds":47.4},"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":{"Seconds":47.399999999999999},"bIsPlaying":false,"Rate":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":47.399999999999999,"bIsPlaying":false,"Rate":0,"Tempo":0,"Beat":101.11999999999999,"Act":3,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1,…}}
```

On the WebSocket, a batch and a single message, and then over HTTP again:

```json
→ {"MessageName":"batch","Parameters":{"Requests":[{"MessageName":"http","Parameters":{"RequestId":3,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetView","parameters":{"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}},"generateTransaction":false}}},{"MessageName":"http","Parameters":{"RequestId":4,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetTransport","parameters":{"Command":{"Seconds":{"Seconds":16.25},"bIsPlaying":false}},"generateTransaction":false}}}]}}
← {"RequestId":3,"ResponseCode":200,"ResponseBody":{"Command":{"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5}}}
← {"RequestId":4,"ResponseCode":200,"ResponseBody":{"Command":{"Seconds":{"Seconds":16.25},"bIsPlaying":false,"Rate":{}}}}
→ {"MessageName":"http","Parameters":{"RequestId":1,"URL":"/remote/object/call","Verb":"PUT","Body":{"objectPath":"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage","functionName":"SetTransport","parameters":{"Command":{"Seconds":{"Seconds":46.25},"bIsPlaying":true}},"generateTransaction":false}}}
← {"RequestId":1,"ResponseCode":200,"ResponseBody":{"Command":{"Seconds":{"Seconds":46.25},"bIsPlaying":true,"Rate":{}}}}
SetTransport {"Command":{"bIsPlaying":false}}
→ 200 {"Command":{"Seconds":{},"bIsPlaying":false,"Rate":{}}}
GetState {}
→ 200 {"ReturnValue":{"Phase":"Show","OpeningSecondsLeft":0,"Seconds":46.25,"bIsPlaying":false,"Rate":0,"Tempo":0,"Beat":98.666666666666671,"Act":3,"View":"Crane","Yaw":0,"Pitch":0,"Zoom":1.5,…}}
```

### A session with the guides' last examples

Real requests and answers of a stage of version 11, sent from Node to a game started as `unreal:game` starts it, with `-PerihelionView=Floor -PerihelionTime=2.8 -AgentMode` and the confetti left out (`-ini:Engine:[ConsoleVariables]:Perihelion.Confetti.Show=0`) (Unreal 5.9.0, 29 December 2026), in one run: the examples that gave each request of the guides its JSON beside its command line, the show held at 2.8 s until the two of the transport. A game on the null driver cannot take them, since the engine starts Remote Control only where it can render.

`"Command":…` stands for the form of a function, shown above:

```json
SetTransport {"Command":{"Seconds":2.8,"bIsPlaying":false,"Rate":1}}
→ 200 {"Command":{"Seconds":2.7999999999999998,"bIsPlaying":false,"Rate":1}}
GetApi {}
→ 200 {"ReturnValue":{"Version":11,"WebSocketMessages":["stage.subscribe","stage.unsubscribe","stage.setScreenDrawings"]}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"FlownFront"},"Parameters":{"Zoom":{"Values":[45]},"HeavyFrost":{"Values":[1]},"Dimmer":{"Values":[0.4]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Apron"},"Parameters":{"ShutterMode":{"ShutterMode":"Strobe"},"StrobeRate":{"Values":[3]},"Dimmer":{"Values":[1]}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"SomeHeldBack"}}
SetLasers {"Command":{"Lasers":[{"Bank":{"Bank":"Gaps"},"Parameters":{"Phase":{"Phaser":{"Beats":8,"Steps":[{"Value":0,"Transition":0,"Width":0.01},{"Value":360}]}}}}]}}
→ 200 {"Command":…}
SetPixelLines {"Command":{"Lines":[{"Parameters":{"Source":{"Source":"Wave"},"Level":{"Level":0.05},"Color":{"Color":{"R":1,"G":0.1,"B":0}},"SecondColor":{"SecondColor":{"R":0.1,"G":0,"B":0.4}},"Length":{"Length":40},"Speed":{"Speed":5}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"SomeHeldBack"}}
SetPixelLines {"Command":{"Lines":[{"Parameters":{"Source":{"Source":"Screens"},"Level":{"Level":0.2}}}]}}
→ 200 {"Command":{"Lines":[{"Line":{},"From":{},"To":{},"Parameters":{"Level":{"Level":0.20000000000000001},"Color":{},"SecondColor":{},"Source":{"Source":"Screens"},"Length":{},"Spacing":{},"Speed":{},"Tail":{}}}]},"ReturnValue":{"FlashForecast":"SomeHeldBack"}}
SetFixtures {"Command":{"Fixtures":[{"Group":{"Group":"Apron"},"Parameters":{"Dimmer":{"Values":[0]}},"Selection":{"Every":2,"Offset":1}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetShow {"Command":{"Effects":{"Confetti":{"StartSeconds":{"StartSeconds":12}},"ConfettiPieces":{"ConfettiPieces":250000}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Mode":{"Mode":"Sparkle"},"Density":{"Density":0.05},"Intensity":{"Intensity":0.6},"FlashSeconds":{"FlashSeconds":0.05}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetStrobes {"Command":{"Strobes":[{"Parameters":{"Mode":{"Mode":"Steady"},"Plates":{"Plates":0.2},"Color":{"Color":{"R":1,"G":0.1,"B":0}}}}]}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetShow {"Command":{"Screens":{"Primary":{"Primary":{"R":0,"G":0.6,"B":1}},"Secondary":{"Secondary":{"Preset":"Accent"}}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetShow {"Command":{"Screens":{"Primary":{"Primary":{"Preset":"Accent"}},"Secondary":{"Secondary":{"Preset":"Key"}}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
SetShow {"Command":{"Screens":{"WallLevel":{"WallLevel":0}}}}
→ 200 {"Command":…,"ReturnValue":{"FlashForecast":"NoneHeldBack"}}
Release {"Command":{"Channels":["Screens"]}}
→ 200 {"Command":{"Channels":["Screens"]}}
SetTransport {"Command":{"Seconds":0,"bIsPlaying":true,"Rate":0.9375}}
→ 200 {"Command":{"Seconds":0,"bIsPlaying":true,"Rate":0.9375}}
SetTransport {"Command":{"Seconds":0,"bIsPlaying":true,"Rate":1}}
→ 200 {"Command":{"Seconds":0,"bIsPlaying":true,"Rate":1}}
Release {"Command":{}}
→ 200 {"Command":{"Channels":[]}}
SetTransport {"Command":{"Seconds":2.8,"bIsPlaying":false,"Rate":1}}
→ 200 {"Command":{"Seconds":2.7999999999999998,"bIsPlaying":false,"Rate":1}}
```
