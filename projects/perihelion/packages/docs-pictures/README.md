# @microeinhundert/perihelion-docs-pictures

This package takes the pictures of the stage that the docs show. It holds the recipe of each picture: its View, its second of the Show, the requests the stage is sent and its size. The package is private.

## Usage

You need a built stage ([`apps/stage/`](../../apps/stage/README.md)), on macOS or Linux. The pictures in the docs come from the Mac, which is the reference for the look. Build and generate it again after a change to it: the pictures show the stage as it was last built, and `take` cannot tell that from its sources. Run the commands in this folder:

```sh
npm run due                      # list the pictures that are due, each with the reason
npm run take                     # take every picture again
npm run take -- flames sparks    # take these pictures again, and those cut from them
```

- **`take`** starts the stage as few times as the sizes and cameras allow, and needs about a minute a picture. The runs wait in the [engine line](../../apps/stage/README.md#the-engine-line). It then writes the pictures into the docs, and nothing before all of them are taken.
- **Look at every picture afterwards.** `take` prints the path of a sheet that shows each one before and after. Check that its alt text and its caption still say what it shows.
- **`due`** starts no stage. A picture is due when its recipe, an example it sends or the stage's C++, shaders or settings changed since it was taken. `taken.json` records what each picture was taken by.
- **One `take` at a time** in a checkout: two would write the same captures.

### Add a picture

1. Add its recipe in `src/features/recipes/model/`. A request is the path of an example in `apps/docs/examples/`, so the picture shows what the page beside it says.
2. Run `npm run take -- <name>`.
3. Give it its alt text in `apps/docs/src/shared/model/`, and show it on a page with `<Capture name="<name>">`.

- **A picture of the Show as it plays by itself** goes into `show-recipes.ts` and is a run of its own. A sitting would jump to its second: the limit on flicker then holds back a strobe, and flames look long burnt out.
- **A picture of a loaded Score** is one of these with `score`, the name of an example of `unreal:examples`. `due` does not see a change to the example itself.
- **An effect that a request fires**, such as the sparks, needs `playedFrom`: the Show then plays into the picture, up to about a second beside the one asked. Look whether the effect stands as its caption says, and take it again where it does not.
