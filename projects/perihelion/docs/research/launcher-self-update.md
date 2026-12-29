# How the Launcher can replace itself on a Mac

What macOS does to an Electron app that is signed ad hoc and swaps itself for a newer build, behind [ADR 0039](../adr/0039-the-launcher-is-an-electron-app-built-with-effect-on-react-router.md) and `packages/updates`. It stays for what is open: "Move to Applications" ([the trial](#the-move-tried-by-hand)), the atomic swap (#3453) and the question of the keychain. Read in December 2026; **[measured]** marks what was tried on the owner's M2 Max, **[inference]** what no source says.

## 1. Why Electron's updater is out

- **What it checks.** On a Mac `autoUpdater` [is Squirrel.Mac](https://github.com/electron/electron/blob/v45.8.2/docs/api/auto-updater.md). As it starts, Squirrel copies the [designated requirement of the running app](https://github.com/Squirrel/Squirrel.Mac/blob/fffea30e4a339a7f7d69a3391314b72548d209bd/Squirrel/SQRLCodeSignature.m#L48-L95), and an update has to [satisfy that requirement](https://github.com/Squirrel/Squirrel.Mac/blob/fffea30e4a339a7f7d69a3391314b72548d209bd/Squirrel/SQRLCodeSignature.m#L103-L148) with every nested part.
  - Its installer [checks it once more](https://github.com/Squirrel/Squirrel.Mac/blob/fffea30e4a339a7f7d69a3391314b72548d209bd/Squirrel/SQRLInstaller.m#L245-L270).
- **What an ad hoc app requires.** "Ad hoc signed code … has a DR but it's tied to that specific version of the code" ([TN3127](https://developer.apple.com/documentation/technotes/tn3127-inside-code-signing-requirements)). In the source, the default is [the hash of the code itself](https://github.com/apple-oss-distributions/Security/blob/Security-61901.120.67/OSX/libsecurity_codesigning/lib/StaticCode.cpp#L2190-L2208). No later build can meet it, and none did **[measured]**.
- **The gap in that argument.** `codesign` takes a requirement of one's own for an ad hoc signature too. With `designated => identifier "…"` alone, Electron's updater replaced the app **[measured]**. Such a requirement proves nothing, since anybody can sign an app with that identifier, so our own key would still have to vouch for the archive first.

- **It does not go back.** Squirrel [tries an installation up to three times](https://github.com/Squirrel/Squirrel.Mac/blob/fffea30e4a339a7f7d69a3391314b72548d209bd/Squirrel/ShipIt-main.m#L47) and restores the old app only where the installation itself broke off, not where the new build fails to start.

## 2. The swap

**Two plain renames by a shell script that outlives the app**, not the atomic swap: since macOS 13 one app may not modify another unless both come from the same team ([App Management](https://developer.apple.com/videos/play/wwdc2022/10096/)), and an ad hoc signature has no team. The price is an instant without an app at its path, 7 to 25 ms.

| What was tried **[measured]**                                                                       | macOS 15.7.2                                                                                                                            | macOS 27.3.1                                                                                                                            |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `renamex_np` with `RENAME_SWAP` on two bundles                                                      | Refused: a request for `kTCCServiceSystemPolicyAppBundles`, denied. Tried once, under Claude Code, which this Mac denies the permission | Passed, the app running or not, without such a request; whether macOS dropped the check or this Mac now grants it was not found (#3453) |
| Two plain renames                                                                                   | Passed, no request                                                                                                                      | Passed                                                                                                                                  |
| A quarantined file copied by `ditto --noqtn` or `cp -X`                                             | The copy is clean only where the other extended attributes are left out too (`--norsrc`, or `--noextattr` with `--noqtn`)               | The copy is marked too; only `xattr -d` takes it off (#3445)                                                                            |
| `spctl --assess` on an ad hoc bundle                                                                | "rejected", yet an unquarantined bundle opens without a question                                                                        | "rejected"                                                                                                                              |
| A file the app wrote or downloaded                                                                  | No `com.apple.quarantine`, only `com.apple.provenance`                                                                                  | The same                                                                                                                                |
| The packaged Launcher in `/Applications`: a good build, one that ends at once, one without a window | Changed over in 2.2 s; went back after 1.7 s; went back after the 60 s limit. macOS asked nothing                                       | Not tried                                                                                                                               |

- **`open -W` answers 0** also for a build that ended with exit code 1, so the script cannot tell a crash from a quit by it.
- **A bundle moves to another folder** only with write permission on the bundle itself, not only on its parent **[measured]**: a copy that a second administrator installed fails there.
- **What breaks the seal:** a Finder attribute on a file, one changed byte, links followed into copies (`zip -qr`). A quarantine attribute and a `.DS_Store` do not **[measured]**.

## 3. What an ad hoc signature loses with each version

- **An ad hoc build is a new program to macOS each time**, since it checks later versions [against the designated requirement](https://developer.apple.com/documentation/technotes/tn3127-inside-code-signing-requirements) it wrote down. So a permission (microphone, camera, screen recording) is asked for again, and the [local network's](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy) cannot be relied on.
- **The keychain asks after each update, whatever we sign with.** `safeStorage` keeps its key in the [file-based keychain](https://developer.apple.com/documentation/technotes/tn3137-on-mac-keychains), where a program without a certificate from Apple is in [the partition of its own code hash](https://github.com/apple-oss-distributions/Security/blob/Security-61901.120.67/securityd/src/clientid.cpp#L282-L287). A certificate of our own would not stop the question **[inference]**; Apple's Developer ID would.
- **Before the API key of [ADR 0041](../adr/0041-a-model-programs-a-score-from-a-measured-grid-and-a-library.md) is built, the owner chooses:** the keychain (read only when a Score is to be programmed, the question announced, a refusal counted as "no key"), a file only the person's account can read (no question, but every program the person runs can read it), or Developer ID, which also ends the detour through System Settings at the first opening.
- **Two public keys from the first public build**, one in use and one whose private half never lies on the working Mac. Without Apple's signature nothing else can vouch for a new key, so with one key a lost key means that everybody downloads the Launcher by hand again.

## 4. What is not proven

- **With a file a browser downloaded**, on an account that has never opened the Launcher: the first opening, "Open Anyway", the translocated start and the first update after it. App Management may treat such a copy in another way.
- **macOS 13, 14 and 26, and the packaged Launcher on 27**; a second administrator, a person without administrator rights, two people logged in at once, a managed Mac.
- **The keychain's question** after an update, its words, and what a refusal does.
- **A power failure between the two renames**, which cannot be tried honestly; the state it leaves can be built by hand.

### The move, tried by hand

**Outcome: open.** "Move to Applications" is built and offered nowhere until a person has tried it on another account of this Mac with a copy a browser downloaded. `OFFERS_MOVE` in the Launcher's `apps/launcher/src/app/lib/applications-folders.ts` decides it: set it to `true` for good once every step holds, and leave it `false` otherwise, so that the words that say what to do by hand stay.

**What has been tried** on 28 December 2026, macOS 15.7.2, without a browser, another account or `/Applications`: the packaged Launcher under an identifier of its own, in a folder called like the one macOS makes for translocation, with a stand-in for the Applications folder **[measured]**. A page script pressed the real button.

- The Launcher quit and the copy opened within 4 s, without a question from macOS. Its notice no longer said that it can't update, and `launcher.log` shows that it asked for its Version list.
- The app had been given `com.apple.quarantine` while it ran. The copy had none, its seal held, and its code hash was the running app's.
- Pressed again with the copy in place, the Launcher stayed open and said that another Perihelion is already in Applications.

So only what hangs on a real download is open: whether macOS really runs that copy from a random place, whether the Launcher may read and copy itself there, and whether the copy opens without a question on an account that has allowed the first one by hand.

**On your own account**, in `projects/perihelion/apps/launcher`. All of it stays on this Mac: the lists and the archives come from a server on the loopback address, which another account of the same Mac reaches too.

1. Set `OFFERS_MOVE` to `true`, and `version` in `package.json` to `0.1.1`. Commit neither.
2. Create two keys, and set the three variables with the public keys the commands print:

   ```sh
   mkdir -p ~/perihelion-trial/files
   npx --no-install launcher create-key --private-key ~/perihelion-trial/first.key
   npx --no-install launcher create-key --private-key ~/perihelion-trial/spare.key
   export PERIHELION_STAGE_VERSIONS=http://localhost:8000/stage-versions.json
   export PERIHELION_LAUNCHER_VERSIONS=http://localhost:8000/launcher-versions.json
   export PERIHELION_VERSION_KEYS=<the first public key>,<the spare public key>
   ```

3. Package the newer Launcher and sign it into a list of its own:

   ```sh
   npm run package
   mv packaged/perihelion-launcher-0.1.1.tar.gz ~/perihelion-trial/files/
   npx --no-install launcher sign-launcher-version --new-list \
     --private-key ~/perihelion-trial/first.key \
     --archive ~/perihelion-trial/files/perihelion-launcher-0.1.1.tar.gz \
     --archive-address http://localhost:8000/perihelion-launcher-0.1.1.tar.gz \
     --launcher-version 0.1.1 --minimum-system 13.0 --platform darwin-arm64 \
     --list ~/perihelion-trial/files/launcher-versions.json
   ```

4. Set `version` back to `0.1.0`, package the Launcher to download, and serve the folder for as long as the trial takes:

   ```sh
   npm run package
   mv packaged/perihelion-launcher-0.1.0.tar.gz ~/perihelion-trial/files/
   python3 -m http.server 8000 --bind 127.0.0.1 --directory ~/perihelion-trial/files
   ```

5. See that no `Perihelion.app` lies in `/Applications`, then switch to the other account with fast user switching, so that the server runs on.

**On the other account.** Do it as an administrator, who can write to `/Applications`, and again as a person without those rights, whose copy goes to `~/Applications`.

1. Download `http://localhost:8000/perihelion-launcher-0.1.0.tar.gz` with Safari, open it in the Finder, and leave `Perihelion.app` in Downloads. `xattr -p com.apple.quarantine ~/Downloads/Perihelion.app` prints a line.
2. Open it. macOS stops it: allow it in System Settings, Privacy & Security, "Open Anyway".
3. The page says that the Stage's download stopped, which is right: there is none on the server. At the top right stands "Launcher can't update". `ps -axo command | grep AppTranslocation` shows the Launcher at a random place. If it shows Downloads instead, the Launcher can update itself there and offers no button: write that down and stop.
4. Press "Launcher can't update", then "Move to Applications". The notice says "Launcher moving", the window closes, and the Launcher opens again within a few seconds.
5. Look for each of these, and write down what differs:
   - macOS asks nothing as the copy opens: no warning, no "Open Anyway", no password.
   - `ps -axo command | grep Perihelion.app` shows it in `/Applications`, or in `~/Applications`.
   - `xattr -lr` on the copy shows no `com.apple.quarantine`, and `codesign --verify --deep --strict` prints nothing.
   - The notice says "New Launcher" with a percentage, then "New Launcher ready": it can update there.
   - Behind the notice stands that you can delete the Launcher you opened before. The next start says it no more.
   - "Restart to update" opens 0.1.1 at the same place, again without a question.
6. Quit the Launcher, open the copy in Downloads once more and press the button again. It says "Another Perihelion is already in Applications." with what to do, and the one there stays as it is.

**Afterwards**, delete on the other account the two apps and `~/Library/Application Support/Perihelion`. On your own, stop the server, delete `~/perihelion-trial` and undo the two edits. The keys are for the trial alone.

**Write here**: the date, the version of macOS, for each kind of account whether each line of step 5 held, and the exact words of any question macOS asked.
