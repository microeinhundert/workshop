# @microeinhundert/perihelion-launcher

The Launcher is the desktop app people play Perihelion with. It downloads the Stage when it is first opened, starts and stops it, warns of its flashing lights, and plays, pauses and seeks its Show. It is an Electron app for Macs with Apple silicon, built with Effect on React Router ([ADR 0039](../../docs/adr/0039-the-launcher-is-an-electron-app-built-with-effect-on-react-router.md)). It is private.

## Usage

Run these in this folder, after `npm ci` at the repository's root:

```sh
npm run dev       # build the Launcher and open it
npm run build     # only build it, into dist/
npm run package   # build it and make the app people download, in release/
```

The Launcher needs a source to download the Stage from, or it says that it has none:

```sh
export PERIHELION_STAGE_RELEASES=https://example.com/stage/releases.json
export PERIHELION_STAGE_KEY=<the public key create-key printed>
npm run package
```

### Publish a Stage

1. **Create the key**, once. The command writes the private key into a new file that only you can read, and prints the public key, which is the value of `PERIHELION_STAGE_KEY`:

   ```sh
   node src/app/cli.ts create-key --private-key ~/perihelion-stage.key
   ```

   Keep the private key out of the repository, and keep a copy of it in a safe place: a Launcher trusts only the key it was built with, so a lost key means a new Launcher for everyone.

2. **Pack the Stage** as a `.tar.gz` that holds the packaged Unreal app, under a name with its version, such as `stage-1.4.0.tar.gz`. `--executable` below is the path of the app's program inside it.

3. **Attach the archive to a GitHub Release** of this repository, and publish the release: the files of a draft are not public. GitHub takes files of less than 2 GiB.

4. **Sign the list** that names it, with the address of the attached file, as the release's page links it. The command reads the archive on your disk, unpacks it once to prove that the Launcher can, and asks nothing of the address:

   ```sh
   node src/app/cli.ts sign-release \
     --private-key ~/perihelion-stage.key \
     --archive stage-1.4.0.tar.gz \
     --archive-address "https://github.com/<owner>/<repository>/releases/download/<tag>/stage-1.4.0.tar.gz" \
     --executable Perihelion.app/Contents/MacOS/Perihelion \
     --stage-version 1.4.0 \
     --api-version 8 \
     --platform darwin-arm64 \
     --list releases.json
   ```

   `--api-version` is the version of the Remote Control API that Stage speaks, which `npm run unreal:remote -- get-api` prints in the [Stage's workspace](../stage/README.md) while it runs. A Launcher downloads only a Stage that speaks its own version.

   Sign the very file you attached. A Launcher throws away an archive with other bytes, and the same Stage packed again has others.

5. **Commit the list** and merge it into `main`, once the archive can be downloaded without signing in to GitHub: a Launcher that reads the list earlier cannot install the Stage. The value of `PERIHELION_STAGE_RELEASES` is the list's address there, `https://raw.githubusercontent.com/<owner>/<repository>/main/<path of the list>`.

Both files can also lie in one folder of any server: leave `--archive-address` out, and upload the archive first and the list after it. The server should answer range requests, so that a broken download goes on where it stopped.

## Reference

### Settings

| Variable                    | What it is                                                                                                            |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `PERIHELION_STAGE_RELEASES` | The address of the signed list of versions: `https`, or `http` on this machine (`localhost`, `127.0.0.1` or `[::1]`). |
| `PERIHELION_STAGE_KEY`      | The Ed25519 public key that has to have signed the list, as `create-key` prints it. It is no secret.                  |

Set both or neither: an empty variable counts as not set, and one without the other fails the build. A build keeps them, and a packaged Launcher reads nothing else. One started with `npm run dev` reads them from its environment too, which then takes the place of what was built in.

### What the packaged app refuses

The packaged app cannot be started as plain Node (`ELECTRON_RUN_AS_NODE`) and ignores `NODE_OPTIONS`, `NODE_EXTRA_CA_CERTS` and `--inspect`. It runs only the code of its own archive, and ends as soon as it reads a part of it that was changed.

### Where it keeps its files

Everything is in `~/Library/Application Support/Perihelion`. To start afresh, quit the Launcher and delete that folder.

- `stage/versions/` holds the Stage it installed, in a folder named after its version, and `stage/archives/` a download that has not ended. Stages of earlier versions stay in `stage/versions/`: delete their folders by hand if you want the room back, while the Launcher is closed.
- `launcher.log` is the log of the last run, and the first place to look when something goes wrong. Each start begins it anew.

### Quitting

The Launcher closes the Stage as it quits and waits for that, 20 seconds at most. Where something hangs longer, it quits all the same and its log says `launcher_quit_unfinished`.

## Limits

- **It is not signed by a known developer.** macOS stops a downloaded copy until the person allows it once, in System Settings under Privacy & Security.
- **It does not update.** A new version of the Launcher is downloaded by hand. An installed Stage stays as it is until a Launcher comes that speaks another version of its API. That Launcher downloads a Stage of its own and does not remove the earlier one ([Where it keeps its files](#where-it-keeps-its-files)).
- **It plays one Stage at a time.** The Stage listens on the fixed port 30020 of this machine, so a Stage started from the project has to be closed first.
- **It plays the Show that is built into the Stage.** Tracks of your own and the editor come later.
- **It runs on Apple silicon alone.** Linux comes later.

## Development

`npm run test:coverage` also builds the Launcher and opens it in Electron, with a stand-in for the Stage, on ports of its own. Those tests are skipped where Electron's program is not downloaded: `npx install-electron` at the repository's root gets it.
