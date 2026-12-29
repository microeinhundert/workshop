# Publishing the Stage and the Launcher

Run the commands in `projects/perihelion/apps/launcher`.

## Publish a Version of the Stage

A Launcher finds the Versions of the Stage in a signed Version list, and downloads the newest that fits it. One that has a Stage already gets the newer one within hours, without asking ([How a newer Stage arrives](../README.md#how-a-newer-stage-arrives)).

1. **Create two keys**, once: the one in use and a spare one. The command writes the private key into a new file that only you can read, never over one that is there, and prints the public key, which is also the name of the key:

   ```sh
   npx --no-install launcher create-key --private-key ~/perihelion-version.key
   ```

   For the spare key, run it a second time on another machine, or into a file on a drive you then unplug. The file of the spare private key stays off the machine you sign on until you need it. `PERIHELION_VERSION_KEYS` holds both public keys, apart by a comma.

   Keep both private keys out of the repository, and a copy of each in a safe place. A Launcher trusts only the keys it was built with, and one of them has to sign the list: a lost or stolen key is changed for the spare one ([Change to the spare key](#change-to-the-spare-key)), but once both are lost, everyone needs a new Launcher.

2. **Pack the Stage.** This starts from `Perihelion.app`, the Stage as an app that opens without Unreal Engine. The repository has no command that makes one yet: those of the [Stage's workspace](../../stage/README.md) all run it from the project, with the engine. Where you make one with Unreal's own packaging, never pass `-CrashReporter`: it would put the engine's crash window into the app, which sends its reports to Epic ([ADR 0044](../../../docs/adr/0044-faults-are-reported-to-sentry-once-a-person-agrees.md)).

   Check the app's signature, and pack it from the folder it lies in, under a name with its version:

   ```sh
   codesign --verify --deep --strict Perihelion.app
   tar --no-xattrs --no-mac-metadata -czf stage-1.4.0.tar.gz Perihelion.app
   ```

   The first command prints nothing where the signature holds. Where it does not, `codesign --force --deep --sign - Perihelion.app` signs the app without an Apple Developer account. Leave out neither of the two long flags of `tar`: a Mac keeps attributes beside some files, and packed with the app they break its signature. Step 4 refuses such an archive.

3. **Attach the archive to a GitHub Release** of this repository, and publish the release: the files of a draft are not public. GitHub takes files of less than 2 GiB.

4. **Add it to the signed Version list**, with the address of the attached file, as the GitHub Release's page links it. `--list` is the file of the list as it is published now, which the command changes; add `--new-list` for the first Version there is, when there is no such file yet:

   ```sh
   npx --no-install launcher sign-stage-version \
     --private-key ~/perihelion-version.key \
     --archive stage-1.4.0.tar.gz \
     --archive-address "https://github.com/<owner>/<repository>/releases/download/<tag>/stage-1.4.0.tar.gz" \
     --executable Perihelion.app/Contents/MacOS/Perihelion \
     --stage-version 1.4.0 \
     --api-version <the version of its API> \
     --platform darwin-arm64 \
     --list stage-versions.json
   ```

   `--api-version` is the version of the Remote Control API that Stage speaks, which `npm run unreal:remote -- get-api` prints in the [Stage's workspace](../../stage/README.md) while it runs. `--executable` is the path of the app's program inside the archive.

   The command reads the archive on your disk and asks nothing of the address. It unpacks the archive once and refuses one that the Launcher cannot unpack, or whose app has a broken signature, so it runs on a Mac. Every other Version stays in the list: a Launcher downloads only a Stage that speaks its own version of the API, so an older Launcher still needs the older Stage.

   Sign the very file you attached. A Launcher throws away an archive with other bytes, and the same Stage packed again has others.

5. **Commit the Version list** and merge it into `main`, once the archive can be downloaded without signing in to GitHub: a Launcher that reads the list earlier cannot install the Stage. The value of `PERIHELION_STAGE_VERSIONS` is the list's address there, `https://raw.githubusercontent.com/<owner>/<repository>/main/<path of the list>`.

Both files can also lie in one folder of any server: leave `--archive-address` out, and upload the archive first and the list after it. The server should answer range requests, so that a broken download goes on where it stopped.

**Never go back to an older list**, such as by reverting the commit. The list has a number that grows by one each time it is signed, and a Launcher refuses every list with a lower number than the highest it has accepted, so that nobody can send it an old one. Change the newest list instead.

To take a Version back, such as one that turns out broken, remove it from the list and publish the list again. Nothing else removes one, and a Launcher that has installed it keeps it:

```sh
npx --no-install launcher remove-stage-version \
  --private-key ~/perihelion-version.key \
  --stage-version 1.4.0 \
  --platform darwin-arm64 \
  --list stage-versions.json
```

## Publish a Version of the Launcher

The Launcher has a signed Version list of its own, `launcher-versions.json`, which the same two keys sign. [Create the keys](#publish-a-version-of-the-stage) first if there are none yet. A Launcher finds newer ones there, downloads them and changes over to them by itself ([How a newer Launcher arrives](../README.md#how-a-newer-launcher-arrives)).

1. **Raise the version** in the Launcher's `package.json`, and run `npm install --package-lock-only --ignore-scripts` at the repository's root. The app takes its version from there, and shows it at the top right. A list takes each version once.

2. **Package it**, on a Mac, with the three variables of [Usage](../README.md#usage) set:

   ```sh
   npm run package
   ```

   It ends with what it made:

   ```text
   app             …/packaged/Perihelion-darwin-arm64/Perihelion.app
   archive         …/packaged/perihelion-launcher-1.4.0.tar.gz
   version         1.4.0
   minimum system  13.0
   size            121893232 bytes
   SHA-256         d3bed443831d661fd690cfc33de1e3e063eae5ef1341517881c6d8deb1908272
   code hash       237ee6ad150ccbc2f2cff287a8031ce751d356e5
   ```

   `minimum system` is the oldest macOS it runs on. The code hash is what the Mac knows this build by: the same build has the same one on every Mac, and any other build another.

3. **Open the app once** and see that it installs a Stage. What is signed can be taken back, but not from those who have it.

4. **Attach the archive to a GitHub Release** of this repository, and publish the release.

5. **Add it to the signed Version list**, with the address of the attached file, as the GitHub Release's page links it. Add `--new-list` for the first Version there is, when there is no such file yet:

   ```sh
   npx --no-install launcher sign-launcher-version \
     --private-key ~/perihelion-version.key \
     --archive packaged/perihelion-launcher-1.4.0.tar.gz \
     --archive-address "https://github.com/<owner>/<repository>/releases/download/<tag>/perihelion-launcher-1.4.0.tar.gz" \
     --launcher-version 1.4.0 \
     --minimum-system 13.0 \
     --platform darwin-arm64 \
     --list launcher-versions.json
   ```

   The command unpacks the archive once. It refuses an app whose signature is broken, and one whose identifier, version or minimum system is another than what is being signed, and says which. It reads the size, the SHA-256 and the code hash off the archive itself.

6. **Commit the Version list** and merge it into `main`, once the archive can be downloaded without signing in to GitHub. The value of `PERIHELION_LAUNCHER_VERSIONS` is the list's address there.

Never go back to an older list here either. To take a Version back, remove it and publish the list again. A Launcher that has only downloaded it deletes it ([How a newer Launcher arrives](../README.md#how-a-newer-launcher-arrives)); one that already runs it keeps it until a newer one arrives:

```sh
npx --no-install launcher remove-launcher-version \
  --private-key ~/perihelion-version.key \
  --launcher-version 1.4.0 \
  --platform darwin-arm64 \
  --list launcher-versions.json
```

The Stage's commands refuse the Launcher's list, and the Launcher's commands the Stage's.

## Change to the spare key

Do this where the key in use is lost, or where somebody else may have it. Every Launcher trusts the spare key already, so all of them go on getting newer Versions. Do each step for both lists.

1. **Sign the list with the spare key** from now on. Name the public key of the old one, once, with the next Version you add or remove, since the list still has its signature:

   ```sh
   npx --no-install launcher sign-stage-version \
     --private-key <the file of the spare private key> \
     --current-key <the public key of the old key> \
     …
   ```

   Publish the list.

2. **Create a new spare key**, as in step 1 above, and build the next Launcher with the two public keys that are good now: `PERIHELION_VERSION_KEYS=<the spare that is now in use>,<the new spare>`.

A Launcher that was built with the old key goes on trusting it. So a stolen key can still sign for every Launcher that has not been replaced by that build.

## The address in Sentry

`PERIHELION_SENTRY_DSN` is the DSN of the project [`perihelion`](https://microeinhundert.sentry.io/issues/?project=perihelion) in the organisation `microeinhundert` at Sentry, whose data lies in Germany. It is one address for the Launcher, the Stage it starts and the client of Remote Control within the Launcher ([ADR 0044](../../../docs/adr/0044-faults-are-reported-to-sentry-once-a-person-agrees.md)).

- **Where it is.** In the project's settings, under [Client Keys (DSN)](https://microeinhundert.sentry.io/settings/projects/perihelion/keys/), for members of the organisation. It has the form `https://<public key>@<host>/<project number>`.
- **How to build with it.** Set it in the environment of the build: `PERIHELION_SENTRY_DSN='<the DSN>' npm run package`. Leave it out of a build that is to report nothing.
- **Who may see it.** Every packaged Launcher holds it, so it is no password: it lets a program send reports and read none. It is not in this repository all the same, since the repository is public and whoever has the address can fill the quota both programs share.
- **When it is misused.** Create a new key on the same page, build the Launcher with it and disable the old one. Launchers built with the old key then report nothing.
- **What the project has to keep on.** "Prevent Storing of IP Addresses", "Data Scrubber" and "Use Default Scrubbers", under Security & Privacy. They come after what both programs take out themselves.
- **In a test**, never this address: a stand-in on `127.0.0.1` takes its place.
