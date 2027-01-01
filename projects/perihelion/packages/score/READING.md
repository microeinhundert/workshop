# Reading the music and the Score

This document is for a program that reads the files of the music and the Score. The fields, types and limits are in the Schemas `Music` and `Score` alone. What they mean is in [`SPECIFICATION.md`](SPECIFICATION.md).

Each rule has a name in bold. If a rule refuses a document, the message ends with its name. A wrong type or range has no rule.

## The text of a file

- **strict-json**: A file is one JSON value (RFC 8259) in UTF-8 without a byte-order mark. `null` is refused, and so is a number that is not finite as a double. A number is never a string, a whole number has no fraction, and a word has the capitals of the Schema.
- **known-fields**: A field that the format does not have is refused.
- **one-key-once**: An object that has a key twice is refused.
- **file-size**: A Score has 16 MiB at most, and the music 4 MiB. Check this before you parse.
- **nesting**: Arrays and objects are nested 32 deep at most. Check this before you parse.
- **small-numbers**: No number in an entry or a preset is above 65,535 or below -65,535.
- **no-empty-object**: No object is empty. The one exception is a framing blade, whose place in its list counts.
- **version-first**: Read `Version` before all else. If you do not know it, refuse the document for that alone.
- **whole-or-refused**: A document is taken whole or refused whole. A refusal names the field by its path in the file, such as `Lanes[0].Clips[2].StartBeat`. Fields that do not fit together are told only once each field is right by itself.

The order of keys has no meaning, so look up `Kind` before you read the rest of a Lane or a `Reaction`.

## Two kinds of JSON

- **plain-fields**: The format's own fields are plain (`"Gap": 4`). So is an entry of heads that has a `Position`.
- **command-fields**: All other entries, presets and drawings are the JSON of the Stage's commands, so what works on a running Stage can be copied into a Score. There an optional field may repeat its name (`"Gap": { "Gap": 4 }`), which Unreal's `FJsonObjectConverter` reads as 0. Use the reader of the commands. To tell the two entries apart, look up `Position` first.

## Identity

- **document-id**: The ID of a document is the SHA-256 of its bytes as they are served, in small hexadecimal digits. `Track` in both documents is the ID of the sound.
- **same-track**: A Score is refused over the music of another Track.

## What only the Stage can refuse

- **stage-refuses**: A drawing whose SVG it cannot read or that needs more than one picture; an effect that lasts longer than its device, in seconds of the Track (1 s for the flames, 15 s for the columns of smoke, 30 s for the bed, 45 s for the jets, 10 minutes for the sparks), Clips that touch taken together; smoke that starts again within a minute of its end, while the machines heat up; and a selection that picks no head. The Stage also counts the pictures of all Clips that show on a panel at once, and refuses too many by the Schema's `picture-budget`.

A Score may have more or fewer beats than its Track, on purpose: a corrected Grid keeps the Score.
