# The Opening and the voice

## The page "Who is on stage?"

A Show that starts from its beginning opens with the [Opening](../../docs/content/docs/%28guides%29/lights/opening.mdx). In its 26 seconds, the LED wall shows the name of the artist and the [voice](#the-voice) announces it. After the warning of flashing lights, the page "Who is on stage?" asks for it:

| Field     | Meaning                                                                                                                                          |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Artist    | The name on the LED wall, at most 120 characters. If it is empty, the wall shows PERIHELION and the voice welcomes to Perihelion.                |
| Say it as | How the voice says the name, if it says it wrong. The wall does not show it. It takes the letters A to Z, with or without an accent, and digits. |
| Opening   | Turns the Opening off and on, for every Show. Without the Opening, the voice says nothing and the Show starts on its first beat.                 |

- **Only a start from the beginning plays the Opening.** A pause, a move on the timeline and the Show that starts again by itself do not.
- **"Skip" ends the Opening within one second.** The last beat and the hit still play.
- **If the Stage does not answer a start, it possibly started the Show.** Thus the window does not say that the start failed. After ten seconds without news from the Stage, you can start the Show again.

## The voice

The Launcher announces the artist: "Ladies and gentlemen." and "Please welcome... Daft Punk!". Without an artist it says "Welcome to Perihelion.". It makes the sound on this Mac in about two seconds, and sends the name nowhere.

The voice is Vyrmathrax of the open speech model Phonon 31m. [The research note](../../../docs/research/announcer-voice.md) gives the reasons and the measurements.

- **How it says a name.** It uses "Say it as" first, then the list of known names in `apps/launcher/src/features/announcement/model/known-names.ts`, then the name as written. It reads a name as an English speaker does.
- **A name that it cannot say gets the generic words**, and the window says so. That is a name with a letter that is not Latin, a name of signs only, such as `!!!`, and a name whose welcome is longer than 5 seconds. The Launcher measures each welcome after the voice has spoken it.
- **The Stage has 5.25 seconds for a welcome**, a quarter of a second more than the Launcher allows. Thus the Stage never refuses what the Launcher serves. `apps/launcher/tests/files/stage-room.test.ts` reads both numbers from the source of the Stage.
- **The Launcher serves the sound to the Stage.** It starts the Stage with `PERIHELION_ANNOUNCEMENTS_PORT`, a port of `127.0.0.1` that changes at every start. The Stage asks for `/<ID>/greeting.wav` and `/<ID>/welcome.wav` when the Show starts. Each is a WAV file with 24 kHz, 16 bits and one channel. The same words have the same ID at every start.
- **Nothing waits for the voice.** If a file is not ready a quarter of a second before its beat, the Opening plays without it, and the log of the Stage says why. If the Launcher cannot make or serve the sound, `launcher.log` contains `announcement_failed` with the reason, or `announcements_not_served`.
- **One announcement at a time.** Shows that are asked for at the same time start one after the other.

The voice adds 70.5 MB to the app. You can ship and sell all of it:

| Part                                             | Size    | License           |
| ------------------------------------------------ | ------- | ----------------- |
| The model, Phonon 31m by Gradium                 | 64.8 MB | Apache 2.0        |
| The voice, Vyrmathrax of its catalogue           | 0.3 MB  | Apache 2.0        |
| What runs the model, `phonon-tts` in WebAssembly | 5.5 MB  | MIT or Apache 2.0 |

The licenses are in `Contents/Resources/licenses` of the app, with a `notice.txt` that says what each is for. The license of the Launcher's typeface is beside them, in `Contents/Resources/typeface-licenses`. **Do not replace the model with another model of Gradium.** The others are not for commercial use.

## Limits

- **The voice does not say every name correctly.** A person has heard only "Daft Punk" in this voice. If it says a name wrong, use "Say it as" or add a line to the list of known names.
- **The Launcher forgets the artist when it quits.** Type the name again after that.
- **Every program on this Mac can ask for an announcement**, because the port needs no password. The program must know the ID, which it can calculate if it guesses the artist.

## Change the voice

The tests of the real voice are skipped if `voice/` is missing, as in CI. `npx --no-install launcher fetch-voice` downloads it. These tests hold the voice to the bytes that the owner chose. If you change the sound on purpose, also with a new version of `phonon-tts`, listen to it. Then write the new hashes into `apps/launcher/tests/files/real-voice.test.ts` and raise `VOICE_VERSION` in `voice-files.ts` of the Launcher, so that the Launcher makes every kept announcement again.
