# @microeinhundert/perihelion-launcher-cli

This package contains `launcher`, the command line of the [Launcher](../../apps/launcher/README.md). It fetches the voice of the Launcher, packages the app, and signs the lists of Versions that the app reads. The package is private.

## Usage

Run a command in the folder of the Launcher, `projects/perihelion/apps/launcher`:

```sh
npx --no-install launcher fetch-voice
```

`npx --no-install launcher --help` lists the commands. `--help` after a command describes its flags. `npm run dev` and `npm run package` of the Launcher run `fetch-voice` and `package` for you. [Publishing](../../apps/launcher/docs/publishing.md) explains the commands for keys and lists.

## Reference

- **The folder.** `fetch-voice` and `package` read and write the folder of the Launcher. In another folder they fail and say so. The other commands take the path of each file.
- **The versions.** `package` uses the version of Electron that the Launcher pins, and `fetch-voice` copies the runtime of the `phonon-tts` that the Launcher installs. This package pins neither.
- **`.`** exports what the Launcher and its command line must agree on: the two products that have Versions, and the files of the voice.
- **`./testing`** exports stand-ins for a packaged Stage and a packaged Launcher, and a way to run `launcher` in a test. The Launcher's own tests install what these commands sign.
