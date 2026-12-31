# @microeinhundert/perihelion-stage-files

This package serves files to a running Stage by ID: the sounds of an Announcement, the sound and the music of a Track, and a Score. The package is private.

## Usage

Give `serveStageFiles` a function that finds a file. It returns the port. Start the Stage with that port in the variable `STAGE_PORT_VARIABLE`:

```ts
import { hashOf, openFile, serveStageFiles } from '@microeinhundert/perihelion-stage-files';
import { Effect, Option } from 'effect';

const serveOneScore = Effect.fn('serveOneScore')(function* (path: string) {
  const score = yield* Effect.flatMap(openFile(path), Effect.fromOption);
  const id = yield* hashOf(score.bytes);

  const port = yield* serveStageFiles((asked) => {
    return Effect.succeed(Option.liftPredicate(score, () => asked._tag === 'Score' && asked.id === id));
  });

  return `http://127.0.0.1:${port}/scores/${id}.json`;
});
```

The server runs until the scope closes.

## Reference

| Address                   | File                                             |
| ------------------------- | ------------------------------------------------ |
| `/<ID>/greeting.wav`      | The first part of an Announcement                |
| `/<ID>/welcome.wav`       | The second part of an Announcement               |
| `/tracks/<ID>/sound.wav`  | The sound of a Track                             |
| `/tracks/<ID>/music.json` | The music of a Track: its Grid, Onsets and so on |
| `/scores/<ID>.json`       | A Score                                          |

- **The ID** of a Track is the SHA-256 of its sound, and the ID of a Score is the SHA-256 of its document.
- **A file is streamed.** The server reads the next piece from the disk when the Stage takes it.
- **Every refusal is the same empty 404.** The server refuses a request with an `Origin` or a `Sec-Fetch-Site`, a request for another host than `127.0.0.1`, every method but GET, and every other address.
- **The finder gets no path.** It gets the kind of the file and the ID, and nothing else of the request.

## Limits

- `openFile` does not open a symbolic link. It treats a link as a file that is missing. It does not check the folders of the path, so check them before you name one.
- If a file changes while the server sends it, the answer breaks off.
- The package does not check what a file contains.
