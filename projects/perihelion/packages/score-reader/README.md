# @microeinhundert/perihelion-score-reader

This package reads the files of a Track: its music and its Score. It turns the text of a file into the document that `@microeinhundert/perihelion-score` describes, or into a failure that says what is wrong and where. The package is private.

## Usage

Read the music first, because the Score must be for the same Track:

```ts
import { readMusic, scoreReaderFor } from '@microeinhundert/perihelion-score-reader';
import { Effect } from 'effect';

const program = Effect.gen(function* () {
  const music = yield* readMusic(musicText);
  const readScore = scoreReaderFor(music.track);

  return yield* readScore(scoreText);
});
```

If you read several Scores of one Track, make its reader once and keep it.

## Reference

- `readMusic` fails with `MusicUnreadable`, and the reader of a Score with `ScoreUnreadable`.
- `refusals` has the first 100 things that are wrong, and `count` says how many there are. The `message` contains the same as text.
- A refusal has the `path` of the field in the file, such as `Lanes[0].Clips[2].StartBeat`, and a `message`. If the field is in a Clip, `clip` is the ID of that Clip. The path is empty if the whole file is refused.
- A file that is too large, nested too deep, no JSON or of another version is refused for that alone.
- Fields that do not fit together are told only once each field is right by itself.
- Of a file with more than 250,000 values, only the first field that is wrong is told.

The rules are in [`SPECIFICATION.md`](../score/SPECIFICATION.md) and [`READING.md`](../score/READING.md) of the format. The message of a refusal ends with the name of its rule.

## Limits

The package takes text and does not open files. Give it the text as it is in the file. Many decoders remove a byte-order mark, and then the reader cannot refuse it.

## Development

Contributors read the [`AGENTS.md`](../../AGENTS.md) of the project.
