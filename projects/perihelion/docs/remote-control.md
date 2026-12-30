# The stage's Remote Control API

The Director (the part of the Launcher that plays a Show) drives the Stage over Unreal's Remote Control API: it calls the functions of one actor, the stage actor, each with one struct in a lighting desk's vocabulary.

How to use it, field by field, is in the [docs](../apps/docs/README.md). What the guard lets through is in [ADR 0037](adr/0037-remote-control-and-mcp-listen-on-localhost-only.md) and `Source/Perihelion/Private/Stage/RemoteControlGuard.h`. This page holds what a change to the API has to keep. What a running stage was sent and answered is in [its sessions](remote-control-sessions.md), which the docs' examples are checked against and the client's tests quote.

## What a change has to keep

- **A command is taken whole or refused whole**, with a 403 that names the field; no value is clamped into its range. The one place where the desk clamps is the sum of a `Swing` and what it is added to, since no command can be refused for what playback adds to it.
- **An optional field repeats its name** (`{"Intensity": {"Intensity": 1}}`), because the engine drops a bare value without a word (`RefusalOfOptional` in `RemoteControlGuard.cpp`). The channels of a head, a laser and a layer of the screens are structs instead (`PerihelionNumbers.h`).
- **The programmer keeps what was asked**, a preset's name, a place in a spread or a phaser, and never the number it came to. Every frame evaluates that with its own presets and beat, so a frame is a pure function of what is held and of the moment.
- **A held transport stops the Score and not the rig**: devices run on in real time, as a real rig keeps strobing and spinning with its timecode stopped. A capture's hold (`-PerihelionPaused`) is another state, which no command but `SetTransport` ends: there every device stands with the moment, so a capture of one moment is the same picture every time.
- **A hold and a resume move nothing.** `SetTransport` without `Seconds` leaves the transport where it stands, in the Opening or in the Show, so a pause that arrives after the hand-over pauses the Show and does not jump back. `Seconds` with any value, 0 included, is a jump into the Show and ends an Opening.
- **No command is refused for flashing.** The limit on flicker stands behind the desk, plays what it allows, and says so in `FlashForecast`: which rate comes through whole hangs on all that flashes, so it is no range of a field. No field, route or console variable lifts it.
- **A layer of the screens counts by its highest cost**, whatever its effects' `Wet`, `Size` and `Amount`, since a channel can bring an effect in at any moment ([ADR 0042](adr/0042-the-screens-are-drawn-into-one-atlas-at-a-texel-to-two-leds.md)).
- **The desk holds 32 drawings at most**: none takes more than 50 MB, so a full desk stays under 1.6 GB.
- **Every change a client would see raises the version** (`APerihelionStage::ApiVersion`), also one that only adds. The spec `Perihelion.PerihelionStage` holds a fingerprint per version and fails where one is missing.
- **The client changes with the C++.** Its tests read the stage's headers and sources and fail where a range, a type, a default, a limit or the version differs, without the engine, so CI runs them (#2488).

A `PUT` needs `Content-Length`: the engine's HTTP server reads no chunked body, and answers 411 and closes the connection before Remote Control or the guard sees the request.
