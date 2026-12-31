# @microeinhundert/perihelion-score

This package contains the format of what the Stage plays over a Track. There are two JSON documents: the music of the Track, and the Score. One Effect Schema for each document gives its types, its JSON, its limits and the reference of its fields. The package is private.

Three documents have the rules:

- [`SPECIFICATION.md`](SPECIFICATION.md) says how a player works out what the Stage shows at a beat. Read it before you write a player.
- [`READING.md`](READING.md) says which files a reader refuses. Read it before you write a reader.
- [`WRITING.md`](WRITING.md) says how to change a Score and keep what a person changed or deleted. Read it, and the specification, before you write a program that writes Scores.

## Usage

`Music` and `Score` are the two Schemas. `scoreFor(track)` is the Schema of a Score that also refuses the Score of another Track. To write a document, make its encoder once and keep it:

```ts
import { Score } from '@microeinhundert/perihelion-score';
import { Schema } from 'effect';

const writeScore = Schema.encodeEffect(Schema.fromJsonString(Score));

const program = writeScore(score);
```

To read a file, use [`@microeinhundert/perihelion-score-reader`](../score-reader/README.md). It also refuses what a Schema cannot see, such as a key that stands twice.

`@microeinhundert/perihelion-score/score-reference` gives both documents to `requireStageFields` of the client, which lists their fields.

`examples/` contains three pairs of documents:

- `short` has one Clip of every kind, and every way to answer the music. It also has a stored position that several Clips use, a Look, and things a person changed and deleted.
- `tempo-change` has music that changes its tempo.
- `moments` belongs to `moments.json`, which says what a player must show at certain beats, and by which rules. The tests of every player read it.

The Track IDs of the examples are made up. No sound exists for them. `npm run unreal:examples -- <folder>` in [`apps/stage`](../../apps/stage/README.md) makes a sound for each and writes all of them into a folder, with the ID of that sound. A program takes them from `@microeinhundert/perihelion-score/examples`, which loads neither the Schemas nor the client of the Stage.

## Reference

- **A refusal ends with the name of its rule**, such as `(fades-in-clip)`. The three documents have each rule under that name. A wrong type or a value out of range has no rule.
- **The Schema names a field in two ways.** If one field is wrong, the path has the names of the JSON. If two fields do not fit together, the path has the names of the code. The reader's failures always have the names of the file.
- **`Version` is the version of one document.** A document of another version is refused.

## Limits

The Schema does not know everything that the Stage knows. The rule `stage-refuses` of `READING.md` lists what the Stage may still refuse.

The Schema does not compare a Score with its music. Acts that are longer or shorter than the Track are allowed.

## Development

Contributors read the [`AGENTS.md`](../../AGENTS.md) of the project.
