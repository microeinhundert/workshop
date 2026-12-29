# How the Launcher can replace itself on a Mac

Research for the updates of the Launcher (#3089): an Electron app for Apple silicon, signed ad hoc, without an Apple Developer account, that swaps itself for a newer build with an updater of its own. For the spec and for the revision of [ADR 0039](../adr/0039-the-launcher-is-an-electron-app-built-with-effect-on-react-router.md).

Read on 27 December 2026. A linked statement is sourced. **[measured]** marks what was tried on this Mac ([Measurements](#measurements)), **[inference]** what follows from sources that do not say it, **[estimate]** a number without a source, and **[search snippet]** a page that refused to be read, known from a search engine's summary alone. Source code is cited at the version Electron 45.8.2 pins or at a release's tag.

## The answer in short

1. **While the Launcher runs**, it reads its own signed list, downloads the newer build, checks the hash, unpacks it beside its other files and checks the seal and the code hash the list names.
2. **At the next start**, or at "Restart now", the old build finds the unpacked one before it opens a window. It hands over to a small shell script and quits.
3. **The script** waits for the old build to quit, moves the old bundle aside and the new one into its place with two plain renames, and opens it with `/usr/bin/open`.
4. **The new build confirms** once its page is up. If it ends or stays silent before that, the script puts the old bundle back, opens it and leaves a note not to try that version again.
5. **The whole sequence worked** with two builds of a stand-in Electron app, and so did going back from a build that ends at once and from one that says nothing **[measured]**. It worked the same with the packaged Launcher in `/Applications`, where macOS asked nothing and refused nothing ([the trial](#the-packaged-launcher-in-applications)).
6. **The atomic swap (`RENAME_SWAP`) is not used:** macOS judged it as one app modifying another and refused it, where plain renames passed **[measured]**. The price is an instant without an app at its path.
7. **It cannot update** where it is translocated, on a read-only volume or in a folder the person may not write. Each is found by a look at the path and two access checks, and each has a sentence of its own ([section 3](#3-where-the-app-cannot-be-replaced)).
8. **After each update macOS asks again for the keychain**, and nothing short of a certificate from Apple changes that ([section 5](#5-what-an-ad-hoc-signature-loses-with-each-version)). That is a product decision to take before the API key of [ADR 0041](../adr/0041-a-model-programs-a-score-from-a-measured-grid-and-a-library.md) is built.
9. **Two public keys are built in from the first public build**, one in use and one kept offline, since a lost only key cannot be replaced.

One premise needs a correction: Electron's own updater is out for the signature the Launcher has today, but not for every ad hoc signature ([section 1](#1-why-electrons-updater-is-out)).

## Measurements

macOS 15.7.2 on an M2 Max. The stand-in was the unpacked Electron 45.8.2 under another bundle identifier, signed ad hoc as a whole, in two builds that differ in their version. It was neither the packaged Launcher nor in `/Applications`, which [a later trial](#the-packaged-launcher-in-applications) was, and nothing carried a quarantine of a real download. macOS 26 and 27 were not tried then; macOS 27 was [later](#again-on-macos-27).

| What was tried                                                               | What happened                                                                                             |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Squirrel.Mac's signature check from build 1 to build 2, default signature    | Refused, −67050, "code failed to satisfy specified code requirement(s)"; the requirement was one `cdhash` |
| Electron's `autoUpdater` with the same builds                                | `error`: the code signature "did not pass validation"; build 1 stayed                                     |
| Both again, signed ad hoc with a requirement of its own, the identifier only | The check passes; `autoUpdater` downloads build 2 and its helper installs it                              |
| `renamex_np` with `RENAME_SWAP` on two bundles                               | "Operation not permitted". The log shows a request for `kTCCServiceSystemPolicyAppBundles`, denied        |
| Plain renames, by Electron's helper and by the script of section 2           | Passed, without such a request in the log                                                                 |
| Foundation's `replaceItemAt`, by the program whose swap was refused          | Passed, without such a request in the log                                                                 |
| The hand-over of section 2, opened with `open`: a good build                 | About 2 s from the hand-over to the new build's confirmation                                              |
| The same with a build that ends at once                                      | Back on build 1 in the same second, seal intact                                                           |
| The same with a build that stays silent                                      | Stopped after the 10 s limit, back on build 1, seal intact                                                |
| A file the app wrote, opened by `open`                                       | No `com.apple.quarantine`, only `com.apple.provenance`                                                    |
| `spctl --assess` on an ad hoc bundle                                         | "rejected", yet the unquarantined bundle opened without a question                                        |
| Checking 254 MB with `codesign --verify --deep --strict` and its `cdhash`    | 2.9 s on a busy Mac; another build and one changed file are both refused                                  |
| A bundle moved to another folder without write permission on the bundle      | "Permission denied"; renamed within its folder, it moves                                                  |
| `Contents` swapped inside a bundle whose parent folder is not writable       | Passed, while the whole bundle was refused                                                                |

### Again on macOS 27

Tried on 29 December 2026 on the same Mac after its move to macOS 27.3.1 (26C91), for #3438, with the same kind of stand-in (Electron 45.8.2, 253 MB, under its own identifier, signed ad hoc as a whole) in a folder under `/tmp`, at a load of 5. The packaged Launcher in `/Applications` was not tried again. The whole record is in [the baseline on macOS 27](macos-27-baseline.md).

| What was tried                                                                   | What happened                                                                                                                                                   |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `renamex_np` with `RENAME_SWAP` through `osascript`, the stand-in stopped        | **Passed**: the two bundles changed places                                                                                                                      |
| The same while the stand-in ran                                                  | **Passed**, and no request for App Management in the log; whether macOS 27 dropped the check or this Mac now grants it to Claude Code could not be read (#3453) |
| A copy of a file marked `com.apple.quarantine`, by `ditto --noqtn` or `cp -X`    | **The copy is marked too**: `ditto` keeps the mark, `cp -X` gets a new one; only `xattr -d` takes it off (#3445)                                                |
| Two plain renames                                                                | 10.7 ms                                                                                                                                                         |
| Checking 253 MB with `codesign --verify --deep --strict`                         | 0.12 to 0.13 s, three times; one changed file is refused ("a sealed resource is missing or invalid")                                                            |
| `spctl --assess` on the ad hoc bundle                                            | "rejected", as before                                                                                                                                           |
| `tar --no-xattrs --no-mac-metadata -czf`, unpacked with `/usr/bin/tar -xpf`      | 119 MB with its 14 links; unpacked in 0.50 s, three times; the seal holds and the code hash is the same                                                         |
| Node's `rename` onto a folder that holds something; `mv` onto an existing folder | `ENOTEMPTY`; `mv` moves into it, as before                                                                                                                      |
| A file a program wrote                                                           | No `com.apple.quarantine`, only `com.apple.provenance`, as before                                                                                               |

### The packaged Launcher in `/Applications`

Tried on 27 December 2026 on the same Mac, macOS 15.7.2 (24G325), for #3118. The Launcher was packaged as its `README.md` says, with its fuses, its archive check and its ad hoc signature, as 0.1.0 and 0.1.1. The older one stood in `/Applications` under a name of its own. The staged build and the old one set aside lay in `~/Library/Application Support/Perihelion/launcher/`. The script was that of section 2, with the limit of 60 s.

| The new build                  | What happened                                                                                            | Without a window |
| ------------------------------ | -------------------------------------------------------------------------------------------------------- | ---------------- |
| 0.1.1 as packaged              | Its window was up 2.2 s after the renames. The old bundle was deleted, 0.1.1 stayed, seal intact         | 2.2 s            |
| One that ends at once          | It had ended 1.7 s after the renames. 0.1.0 was put back and opened, seal intact, 0.1.1 noted as refused | 2.2 s            |
| One that runs without a window | Stopped after the 60 s limit. 0.1.0 was put back and opened, seal intact, 0.1.1 noted as refused         | 60 s             |

- **macOS put no question and refused nothing**, neither to the script nor to the `cp` and `rm` with which Claude Code put the trial app there and took it away. So there are no words of macOS to record. The log holds no request of theirs for `kTCCServiceSystemPolicyAppBundles`, the permission of App Management. It names the Launcher as the program responsible for the script's `open`, as it will be in the real update.
- **The log shows a protection that ends by itself.** At the first start of each new copy the system wrote "Registered app bundle for protection", and 1.5 to 1.8 s later "Unregistering bundle for protection after scan". No rename fell between the two lines. An app with a developer's team that started in the same minute got the first line and not the second, so the protection may stay only where there is a team **[inference]**. Whether a downloaded copy of the Launcher that was allowed by hand stays protected is not known.
- **The archive keeps the seal.** 0.1.1 was packed with `tar --no-xattrs --no-mac-metadata -czf` (122 MB) and unpacked with `/usr/bin/tar` in 1.3 s. `codesign --verify --deep --strict` passed in 0.4 s, and the code hash was that of the packaged app. In the trial the running Launcher unpacked it, before it quit.
- **The two renames took** no more than 7 to 25 ms, with the start of both `mv`.
- **`open -W` answers 0** also for a build that ended with exit code 1, so the script cannot tell a crash from a quit by it.
- **A refused build stays known to the system.** After going back, LaunchServices still listed the build in the staging folder, under the Launcher's own identifier. Deleting the refused build once its version is noted leaves the system one Launcher to find **[inference]**.

What stood in for parts that do not exist yet:

- **The confirmation** was a file a watcher outside the app wrote as soon as the new process had a window on the screen, which the Launcher shows once its page is ready to be shown. The page itself confirmed nothing.
- **"Restart to update"** was a timer added to the old build alone, never committed: it waited for a file, unpacked the archive, started the script and quit the Launcher in its usual way. The seal and code hash were not checked again before the hand-over.
- **The two bad builds** had their main program replaced by one line each: `process.exit(1)`, and a timer that does nothing.
- **The older app was copied** into `/Applications` with `cp`, not dragged there in the Finder, and carried no quarantine. The screen was locked throughout, and the windows opened behind the lock.

## 1. Why Electron's updater is out

- **What it checks.** On a Mac `autoUpdater` [is Squirrel.Mac](https://github.com/electron/electron/blob/v45.8.2/docs/api/auto-updater.md). As it starts, Squirrel copies the [designated requirement of the running app](https://github.com/Squirrel/Squirrel.Mac/blob/fffea30e4a339a7f7d69a3391314b72548d209bd/Squirrel/SQRLCodeSignature.m#L48-L95), and an update has to [satisfy that requirement](https://github.com/Squirrel/Squirrel.Mac/blob/fffea30e4a339a7f7d69a3391314b72548d209bd/Squirrel/SQRLCodeSignature.m#L103-L148) with every nested part. Its installer [checks it once more](https://github.com/Squirrel/Squirrel.Mac/blob/fffea30e4a339a7f7d69a3391314b72548d209bd/Squirrel/SQRLInstaller.m#L245-L270).
- **What an ad hoc app requires.** "Ad hoc signed code … has a DR but it's tied to that specific version of the code" ([TN3127](https://developer.apple.com/documentation/technotes/tn3127-inside-code-signing-requirements)). In the source, the default is [the hash of the code itself](https://github.com/apple-oss-distributions/Security/blob/Security-61901.120.67/OSX/libsecurity_codesigning/lib/StaticCode.cpp#L2190-L2208). No later build can meet it, and none did **[measured]**.
- **The gap in that argument.** `codesign` takes a requirement of one's own for an ad hoc signature too. With `designated => identifier "…"` alone, Electron's updater replaced the app **[measured]**. Such a requirement proves nothing, since anybody can sign an app with that identifier, so our own key would still have to vouch for the archive first.

**Recommendation.** Keep the own updater, for reasons that hold in both cases:

- Squirrel does not go back when the new build does not start. It [tries an installation up to three times](https://github.com/Squirrel/Squirrel.Mac/blob/fffea30e4a339a7f7d69a3391314b72548d209bd/Squirrel/ShipIt-main.m#L47) and restores the old app only where the installation itself broke off.
- It would download again what the Launcher has already checked, or be pointed at a local file through its [`file://` support](https://github.com/electron/electron/blob/v45.8.2/docs/tutorial/updates.md).
- It makes the Launcher's identity one that any program can claim.

A sentence for the ADR: "Electron's updater installs only a build that meets the running app's designated requirement. That of an ad hoc signature is the hash of the one build, so no later build meets it. A requirement that names only the identifier would pass, but anybody can meet it, and that updater does not go back from a build that does not start."

## 2. The swap

### How the two known updaters do it

| Step            | Sparkle 2.11.1                                                                                                                                                             | Squirrel.Mac (as Electron pins it)                                                                                                                                                                        |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who swaps       | A separate program, once the app [has quit](https://github.com/sparkle-project/Sparkle/blob/2.11.1/Autoupdate/AppInstaller.m)                                              | A separate program, `ShipIt`, once [every copy at that path has quit](https://github.com/Squirrel/Squirrel.Mac/blob/fffea30e4a339a7f7d69a3391314b72548d209bd/Squirrel/ShipIt-main.m#L92-L101)             |
| Where it stages | A temporary folder [on the app's own volume](https://github.com/sparkle-project/Sparkle/blob/2.11.1/Sparkle/SUFileManager.m#L666-L669), if the update is not on it already | The [user's temporary folder](https://github.com/Squirrel/Squirrel.Mac/blob/fffea30e4a339a7f7d69a3391314b72548d209bd/Squirrel/SQRLInstaller.m#L426-L449)                                                  |
| The swap        | `RENAME_SWAP`, else [old aside, new in](https://github.com/sparkle-project/Sparkle/blob/2.11.1/Autoupdate/SUPlainInstaller.m#L232-L318)                                    | [Two `rename` calls](https://github.com/Squirrel/Squirrel.Mac/blob/fffea30e4a339a7f7d69a3391314b72548d209bd/Squirrel/SQRLInstaller.m#L572-L655): old aside, new in. Across volumes it deletes and copies  |
| Going back      | Only where the second move fails                                                                                                                                           | Where the installation broke off, also [at the next run](https://github.com/electron/electron/blob/v45.8.2/patches/squirrel.mac/fix_don_t_leave_a_broken_app_behind_when_an_install_is_interrupted.patch) |
| Quarantine      | [Removed](https://github.com/sparkle-project/Sparkle/blob/2.11.1/Autoupdate/SUPlainInstaller.m#L46-L53)                                                                    | [Removed](https://github.com/Squirrel/Squirrel.Mac/blob/fffea30e4a339a7f7d69a3391314b72548d209bd/Squirrel/SQRLInstaller.m#L656-L710)                                                                      |

Neither watches whether the new build starts, so that part is ours.

### What decides the mechanism

- **Never write into the installed bundle.** macOS [keeps the signature of a file in the kernel](https://developer.apple.com/documentation/security/updating-mac-software) and does not drop it when the file changes, which crashes the updated app later. A bundle that moves in whole brings files of its own.
- **Node cannot swap.** `rename` over a folder that holds something fails with `ENOTEMPTY` **[measured]**, and Node has no `renamex_np`. The system's `osascript` can call it **[measured]**, but see the next point.
- **The atomic swap meets App Management.** Since macOS 13 macOS [blocks one app from modifying another](https://developer.apple.com/videos/play/wwdc2022/10096/) and tells the person, unless both come from the same team. An ad hoc signature has no team. Sparkle [avoids the atomic swap](https://github.com/sparkle-project/Sparkle/blob/2.11.1/Autoupdate/SUPlainInstaller.m#L345-L383) where the teams differ, because the system would think that the update is being modified. Here it was refused, and plain renames were not **[measured]**.
  - The refused swap ran under Claude Code, which this Mac denies the permission, while the stand-in app was running. It was tried once. Whether macOS would allow it to the Launcher itself was not tried.
- **Electron's `app.relaunch` does not fit.** It starts the [helper inside the bundle](https://github.com/electron/electron/blob/v45.8.2/shell/browser/relauncher.cc#L49-L56), which the swap replaces, and then the program [directly](https://github.com/electron/electron/blob/v45.8.2/shell/browser/relauncher_mac.cc) and not through the system. `open` starts it as a double click does.
- **The helper is a shell script.** The packaged Launcher cannot run as plain Node (the `RunAsNode` fuse is off). Electron's own [move to the Applications folder](https://github.com/electron/electron/blob/v45.8.2/shell/browser/ui/cocoa/electron_bundle_mover.mm) uses the same shape: a detached `/bin/sh` that waits for the process to end and calls `open`.
- **The script outlives the app** only in a process group of its own: when a job ends, launchd kills what is left of its group (`man launchd.plist`, `AbandonProcessGroup`). Node's `detached: true` gives it one, and it survived **[measured]**.

### Recommendation

1. **Stage** in `~/Library/Application Support/Perihelion/launcher/`, which is on the same volume as `/Applications` on a Mac as it comes ([measured](#measurements) here by the device number). Compare the device numbers of that folder and of the bundle first; where they differ, the Launcher counts as one that cannot update.
2. **Apply at the start**, after the single-instance lock and before the window, the log and the Stage. Applied at the quit, no one would be there to go back when the next start fails.
3. **Hand over** with `spawn('/bin/sh', ['-c', SCRIPT, 'sh', …], { cwd: '/', detached: true, stdio: 'ignore' })` and `unref()`. The text goes along as an argument, so no script lies on the disk to be changed, and every path is a parameter and never part of the text.
4. **In the script:**
   1. Wait for the old process by its id, with a limit.
   2. Check that nothing stands at the two targets, since `mv` onto an existing folder moves into it **[measured]**.
   3. Move old aside and new in. If the second move fails, move the old one back.
   4. Start `open -W` in the background and wait for the confirmation. `open -W` ends with the app, so an early end shows at once.
   5. Without a confirmation, stop the new build, move both back, write down the refused version and its hash, and open the old one.
5. **Confirm** once the page has answered, not when the process starts. A limit of 60 s **[estimate]**: the first start of a new bundle is slower, and a slow Mac must not lose a good update.
6. **Before the confirmation the new build changes no file of the person in a way the old one cannot read**, or going back leaves the old build with files it does not know.
7. **Delete the old bundle** after the confirmation. A build that breaks later is mended by a newer version only.

What stays open to an accident is the instant between the two renames, one millisecond in Squirrel's log **[measured]**. If the power fails there, nothing stands in `/Applications`, and the old app lies whole in the staging folder.

- Keep it there under its own name, `Perihelion.app`, so that a search of the Mac can find it.
- Let a Launcher that starts from the staging folder put itself back.

## 3. Where the app cannot be replaced

### Translocation

- **When.** A quarantined app that was not moved is opened from a random, read-only place: Apple says so of [an app opened where it was downloaded](https://developer.apple.com/documentation/xcode/packaging-mac-software-for-distribution), and that one that was moved first is not affected.
- **How the system decides.** By [flags in the quarantine attribute](https://github.com/apple-oss-distributions/Security/blob/Security-61901.120.67/OSX/libsecurity_translocate/lib/SecTranslocate.h): without the attribute, or with its "do not translocate" flag, nothing happens.
- **How often.** Apple's page says only at the first launch, while the source names no such limit. So look at every start.
- **How to see it.** The path is [`…/AppTranslocation/<UUID>/d/Perihelion.app`](https://github.com/apple-oss-distributions/Security/blob/Security-61901.120.67/OSX/libsecurity_translocate/lib/SecTranslocate.h). Sparkle [looks for `/AppTranslocation/`](https://github.com/sparkle-project/Sparkle/blob/2.11.1/Sparkle/SUHost.m#L200-L204) in it, which needs no private call.
- **What ends it.** Moving the app in the Finder. A `mv` in the Terminal is [said not to](https://mjtsai.com/blog/?p=14842) **[search snippet]**.
- **Electron can move it.** [`app.moveToApplicationsFolder()`](https://github.com/electron/electron/blob/v45.8.2/docs/api/app.md) copies the app, removes the quarantine from the copy and opens it ([source](https://github.com/electron/electron/blob/v45.8.2/shell/browser/ui/cocoa/electron_bundle_mover.mm)). It does nothing where any folder of the path is called `Applications`, and it asks for an administrator's password where the folder is not writable. Not tried here.
- **The Launcher moves itself without it.** Electron's call takes no folder, so no test could keep it away from the real `/Applications`, and it knows nothing of `~/Applications`. `@microeinhundert/updates` copies the app instead, checks the copy's seal and that its code hash is the running app's, puts it in place with one rename and opens it once the app has quit.
- **What removes the quarantine from a copy.** Not `ditto --noqtn` alone, though its manual says that the flag does not keep "quarantine information": the attribute is copied with the other extended attributes, as it is without a flag. It is gone only where those are left out too, by `--norsrc`, or by `--noextattr` together with `--noqtn`. The Launcher passes all three, and the seal of the copy stays whole **[measured]**.

### What to check, in this order, and what to say

The checks run before a download, so that nothing is fetched in vain. The message appears only where a newer version exists, as a calm line beside the rest and never as a failure. The words are a proposal.

| Case                                     | How it is found                                                                | What the Launcher says                                                                                               | What it offers                |
| ---------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Translocated, as from Downloads          | `/AppTranslocation/` in the bundle's path                                      | "A new version is ready. Move Perihelion to your Applications folder to get it."                                     | "Move it", as above           |
| A disk image or another read-only volume | `access` for writing on the parent folder answers `EROFS` (`man 2 access`)     | The same sentence                                                                                                    | The same button               |
| A folder or a bundle one may not write   | `access` for writing on the parent folder and on the bundle: `EACCES`, `EPERM` | "A new version is ready. This copy of Perihelion belongs to another account of this Mac, which has to open it once." | Nothing to press              |
| Another volume than the staging folder   | Different device numbers                                                       | The sentence of the first case                                                                                       | The same button               |
| A managed Mac that forbids it            | Not found ahead; a rename fails                                                | "The new version could not be put in place." The old one goes on                                                     | Try again at the next version |

- **Both checks are needed.** A bundle moves to another folder only with write permission on the bundle itself, not only on its parent **[measured]**. `/Applications` belongs to `root` and lets administrators write (seen on this Mac), so a copy a second administrator installed passes the first check and fails at the second.
- **A person without administrator rights** can keep the app in `~/Applications`, where all of this works **[inference]**.
- **Swapping `Contents` alone** works without write permission on the parent folder **[measured]**, and Squirrel has it [behind a setting](https://github.com/Squirrel/Squirrel.Mac/blob/fffea30e4a339a7f7d69a3391314b72548d209bd/Squirrel/SQRLInstaller.m#L578-L612). It reaches into the installed bundle, which App Management is about, so it is not recommended.
- **A managed Mac** can [forbid the person to override Gatekeeper](https://support.apple.com/en-kz/guide/platform-support/review-gatekeeper-security-technology-runtime-supbb8762b42/26/web/28). The Launcher then does not open there at all, so no update is lost.
- **Another person's running copy.** On a Mac with two people logged in, the swap changes the bundle under the other one's running Launcher. Its open files stay, but a helper process it starts later comes from the new build **[inference]**. Rare enough to accept, and it says so in the README's limits.

## 4. Quarantine and Gatekeeper

- **What the Launcher downloads carries no quarantine.** An app's files get it by default only with [`LSFileQuarantineEnabled`](https://developer.apple.com/library/archive/documentation/General/Reference/InfoPlistKeyReference/Articles/LaunchServicesKeys.html) in its `Info.plist`, whose default is false. Electron's [does not have it](https://github.com/electron/electron/blob/v45.8.2/shell/browser/resources/mac/Info.plist), and the written file had none **[measured]**.
- **So the new build opens without a question.** Gatekeeper [asks before downloaded software opens for the first time](https://support.apple.com/en-us/102445), which it knows by that attribute. The swapped build opened at once, although Gatekeeper's own verdict on an ad hoc bundle is "rejected" **[measured]**. The person allows the Launcher once, and no update asks again.
- **It is still scanned.** All software is [checked for known malicious content the first time it is opened](https://support.apple.com/guide/security/gatekeeper-and-runtime-protection-sec5599b66df/web).
- **The signature has to be whole.** On Apple silicon the system [runs only signed code, for which an ad hoc signature is enough](https://developer.apple.com/documentation/macos-release-notes/macos-big-sur-11_0_1-universal-apps-release-notes). Never sign on the person's Mac: that would cover up a damaged build.

What newer versions changed:

- **macOS 13** checks the integrity of [all notarized apps, not only quarantined ones](https://developer.apple.com/videos/play/wwdc2022/10096/). The Launcher is not notarized.
- **macOS 15** took away the [Control-click that overrode Gatekeeper](https://developer.apple.com/news/?id=saqachfa): the first opening goes through System Settings, where the button stays [for about an hour](https://support.apple.com/guide/mac-help/mh40617/mac).
- **macOS 26 and 27.** The release notes read (26, 26.1, 26.2, 26.4, 27 and 27.2) name no change for ad hoc apps. [27](https://developer.apple.com/documentation/macos-release-notes/macos-27-release-notes) has two notes near by: `spctl` can purge old entries, and launchd refuses property lists that carry the quarantine attribute.

What breaks the seal, and what does not:

| Change to a sealed bundle                                                   | `codesign --verify --deep --strict` **[measured]**                            |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| A Finder attribute on a file (`com.apple.FinderInfo`)                       | Refused: "resource fork, Finder information, or similar detritus not allowed" |
| `com.apple.quarantine`, `com.apple.provenance` or an attribute of one's own | Passes                                                                        |
| A `.DS_Store` added                                                         | Passes                                                                        |
| One byte added to a file of a framework                                     | Refused: "a sealed resource is missing or invalid"                            |
| Symbolic links of the frameworks followed into copies                       | Refused                                                                       |

**Recommendation.** Do not strip attributes: a tidy archive brings none, and a bundle that arrives with some is one to refuse. Check the unpacked build with `/usr/bin/codesign --verify --deep --strict -R '=cdhash H"…"'` and the hash from the signed list, once after unpacking and once more before the hand-over, since it may have lain there for days.

## 5. What an ad hoc signature loses with each version

macOS writes down an app's designated requirement with each permission and [checks later versions against it](https://developer.apple.com/documentation/technotes/tn3127-inside-code-signing-requirements). An ad hoc build is a new program to it each time.

| What                      | After each update                                                                                                                                                                                                                      | Does the Launcher have it                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Keychain, `safeStorage`   | Asks again, says [Electron](https://github.com/electron/electron/blob/v45.8.2/docs/api/safe-storage.md)                                                                                                                                | Planned, for the API key                                               |
| Microphone, camera, files | Asks again, says [TN3127](https://developer.apple.com/documentation/technotes/tn3127-inside-code-signing-requirements) of the microphone; for files **[inference]**                                                                    | No                                                                     |
| Screen recording          | [Is lost](https://developer.apple.com/forums/thread/795739) **[search snippet]**                                                                                                                                                       | No                                                                     |
| Local network             | Cannot be relied on: it [goes by the signature, and Apple asks for one of its own](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy)                                                     | No: it talks to `127.0.0.1`, which is no local network **[inference]** |
| Firewall                  | Allows by itself only [apps signed by a valid certificate authority](https://support.apple.com/guide/mac-help/mh11783/mac), so it asks where somebody connects from outside. Whether an allowed ad hoc app stays allowed was not found | No: it opens no port, and the Stage listens on the loopback address    |
| Opening at login          | [May silently fail](https://github.com/electron/electron/blob/v45.8.2/docs/api/app.md) even without an update, as the app is not notarized                                                                                             | No, and it should not be offered                                       |

The Stage is started by the Launcher, so a permission it asks for would be the Launcher's too: the log names a "responsible" program for each request, which was the one that had started the asking one **[measured]**.

### Why the keychain asks, whatever we sign with

- Chromium keeps the key of `safeStorage` through [`SecItemAdd`, without asking for the newer keychain](https://github.com/chromium/chromium/blob/156.0.8078.159/crypto/apple/keychain_v2.mm), so it lands in the [file-based one with its access lists](https://developer.apple.com/documentation/technotes/tn3137-on-mac-keychains). The newer one needs an entitlement that Apple's provisioning profile has to grant.
- Beside the access list, each item names the partitions that may read it. A program signed with a certificate from Apple is in the partition of its team. Every other one is in [the partition of its own code hash](https://github.com/apple-oss-distributions/Security/blob/Security-61901.120.67/securityd/src/clientid.cpp#L282-L287).
- A program outside the list makes the system [ask the person and add it](https://github.com/apple-oss-distributions/Security/blob/Security-61901.120.67/securityd/src/acls.cpp#L159-L255).

So a stable requirement, and even a certificate we made ourselves, would not stop the question **[inference]** from that source.

### Could the Launcher get a stable identity?

| Way                                       | Same identity for the next version                                                                                                                                                                                         | What it costs                                                                                                                                                                                                               |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ad hoc, as today                          | No                                                                                                                                                                                                                         | The questions above                                                                                                                                                                                                         |
| Ad hoc, with only the identifier required | Yes for the requirement **[measured]**, no for the keychain                                                                                                                                                                | Any program that takes the identifier inherits the permissions **[inference]**. Not recommended                                                                                                                             |
| A certificate of our own                  | Yes for the requirement: identifier and [the certificate's hash](https://github.com/apple-oss-distributions/Security/blob/Security-61901.120.67/OSX/libsecurity_codesigning/lib/drmaker.cpp#L85-L122); no for the keychain | A second secret to keep for good. On another Mac nothing to install **[inference]**, and the first opening stays as it is, since the developer is still not [identified](https://support.apple.com/en-us/102445). Not tried |
| Apple's Developer ID                      | Yes, for everything                                                                                                                                                                                                        | The account the owner decided against for now                                                                                                                                                                               |

**Recommendation.** Stay ad hoc: nothing the Launcher does today hangs on the identity. Before the API key is built, the owner chooses between these:

- **The keychain, as ADR 0041 says.** After each update macOS asks at the first use of the key, probably for the login password (the question itself was not seen). Read the key only when a Score is to be programmed, never at the start, so the question comes where it makes sense, and let the Launcher announce it. A refusal counts as "no key", since `safeStorage` then [answers that it is not available for now](https://github.com/chromium/chromium/blob/156.0.8078.159/components/os_crypt/async/browser/keychain_key_provider.mm).
- **A file that only the person's account can read.** No question ever, but every program the person runs can read it.
- **Developer ID**, which also ends the detour through System Settings at the first opening.

## 6. The signed list

Today's list ([`version.ts`](../../../../packages/updates/src/features/version-list/model/version.ts)) is signed as one text, and an archive is checked against its size and SHA-256. That stays. For the Launcher's own list these fields are needed:

| Field                                                              | Why                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `product`, the bundle identifier                                   | One key signs two lists. Without it the list of the one could be served as that of the other, for which Sparkle added [a rule of its own](https://github.com/sparkle-project/sparkle-project.github.io/blob/09a92817c872fc02d9c706ecd5455631be8ee7b6/documentation/index.md)                      |
| `sequence`, a number that grows with each list                     | An older list with a valid signature is told apart                                                                                                                                                                                                                                                |
| `version`, `platform`, `archive`, `size`, `sha256`, `unpackedSize` | As for the Stage                                                                                                                                                                                                                                                                                  |
| `cdhash`                                                           | The staged app can be checked again before the swap, without the archive                                                                                                                                                                                                                          |
| `minimumSystem`                                                    | The system [does not open an app below its `LSMinimumSystemVersion`](https://developer.apple.com/documentation/bundleresources/information-property-list/lsminimumsystemversion), 13.0 in this Electron. A later Electron may raise it, and the update would then end on a Mac that cannot run it |

`apiVersion` and `executable` have no use here.

- **No downgrade.** Install only a version above the running one, by Semantic Versioning. After unpacking, the bundle's own identifier, version and minimum system have to equal the list's. Sparkle [compares the bundle's version too](https://github.com/sparkle-project/Sparkle/blob/2.11.1/Autoupdate/SUPlainInstaller.m#L321-L343) before it installs.
- **No replay.** Keep the highest `sequence` seen per product and refuse a lower one: this is the [rollback attack](https://github.com/theupdateframework/specification/blob/e2bc7d83d0740aaae8dd7133dd4f237ce3d86b16/tuf-spec.md) of The Update Framework.
- **A list held back** (its "freeze attack") is met there by an expiry date. Not recommended here: the owner would have to sign again on a schedule, and a missed date would stop every update. The list comes over HTTPS from the repository, so whoever holds it back controls the repository.
- **A refused version** is not tried again: keep its version and hash beside the sequence. A mended build gets a new version.

### Keys

- **The risk.** Sparkle can change its key only because [Apple's signature vouches for the new one](https://github.com/sparkle-project/sparkle-project.github.io/blob/09a92817c872fc02d9c706ecd5455631be8ee7b6/documentation/index.md). We have none, so with one key built in, a lost key means that everybody downloads the Launcher by hand again.
- **Recommendation: two keys from the first public build.** The Launcher trusts a set, the one in use and a spare whose private half never lies on the working Mac. The envelope names with each signature the key it is by, and one valid signature is enough.
- **To change:** sign with the spare a build that trusts the spare and a new spare, and no longer the old key.
- **What it does not do.** A stolen key can sign until each Launcher has made that update. The Update Framework asks for [several signatures at once](https://github.com/theupdateframework/specification/blob/e2bc7d83d0740aaae8dd7133dd4f237ce3d86b16/tuf-spec.md) against that, which is more than one owner with one repository gains from.
- **The format is free to change now**, since no public Launcher reads it yet.

## 7. The archive

| Packed and unpacked with **[measured]**                       | Seal   | Links | Size   | Unpacking |
| ------------------------------------------------------------- | ------ | ----- | ------ | --------- |
| `tar -czf`, and the Launcher's own `tar` call                 | Whole  | 14    | 120 MB | 1.0 s     |
| The same, made with `--no-xattrs --no-mac-metadata`           | Whole  | 14    | 120 MB | 0.7 s     |
| `ditto -c -k --sequesterRsrc --keepParent`, and `ditto -x -k` | Whole  | 14    | 121 MB | 1.1 s     |
| The same zip, unpacked with `tar -xpf`                        | Whole  | 14    | 121 MB | 0.7 s     |
| `zip -qry`, and `ditto -x -k`                                 | Whole  | 14    | 120 MB | 1.0 s     |
| `zip -qr`, which follows links                                | Broken | 0     | 360 MB | 3.8 s     |

- **Both formats keep a signature**, as long as the tool stores links as links, which Sparkle [warns of too](https://github.com/sparkle-project/sparkle-project.github.io/blob/09a92817c872fc02d9c706ecd5455631be8ee7b6/documentation/publishing/index.md). The signature lies in the files, not in their attributes.
- **Attributes.** On a Mac `tar` writes extended attributes into the archive by default and, run by a person, does not take them out again unless asked (`man tar`, `--mac-metadata` and `--xattrs`). The Launcher's `-p` asks for them. An archive made without them cannot bring any.
- **GitHub Releases** takes any file [under 2 GiB](https://github.com/github/docs/blob/4810584fb4e8cbac9a162cda0bdcad0b35de0dea/content/repositories/releasing-projects-on-github/about-releases.md), up to 1,000 in a release, and asks nothing of its format. The stand-in's archive is 120 MB.
- **Apple** describes [`ditto`'s zip](https://developer.apple.com/documentation/xcode/packaging-mac-software-for-distribution) for giving an app to people.

**Recommendation.** One `.tar.gz`, made with `tar --no-xattrs --no-mac-metadata -czf`, so that the unpacking of the Stage serves both. It can also be the file people download first: Sparkle [supports one archive for both](https://github.com/sparkle-project/sparkle-project.github.io/blob/09a92817c872fc02d9c706ecd5455631be8ee7b6/documentation/index.md). It holds the app alone and nothing beside it, which the same page asks for because of translocation. The signing command unpacks it once and checks the seal, as it already proves that the Stage's can be unpacked.

## 8. What is not proven

Needs a second Mac, or an account that has never opened the Launcher, and a file a browser downloaded:

1. **The first opening:** the warning, "Open Anyway", the translocated start, and the first update after it.
2. **"Move to Applications"** from a really translocated copy, and that the moved copy opens without a question and updates ([the steps](#the-move-tried-by-hand)).
3. **An update of a copy that was downloaded**, allowed by hand and dragged into `/Applications` in the Finder. [The trial there](#the-packaged-launcher-in-applications) passed with a copy that never had a quarantine, and App Management may treat the other in another way.
4. **macOS 26 and 27.** Only 15.7.2 was at hand. Since 29 December the Mac runs 27.3.1, where [the stand-in's readings](#again-on-macos-27) were taken again: the atomic swap passed there, and a copy keeps the mark of a download. The packaged Launcher's change-over has not been tried on 27, and 26 not at all.
5. **A second account:** an administrator who did not install the app, a person without administrator rights, and two people logged in at once.
6. **A managed Mac.**

Can be tried on one Mac, but was not, since it touches the person's own settings:

7. **The keychain's question** after an update, its words, and what a refusal does.
8. **A certificate of our own**, which needs a new identity in the keychain.
9. **The atomic swap by the Launcher itself.** If it passed in `/Applications`, it would close the instant without an app.

Cannot be tried honestly at all: a power failure between the two renames. The recovery can be tested by building that state by hand.

### The move, tried by hand

**Outcome: open.** "Move to Applications" is built and offered nowhere until a person has tried it on another account of this Mac with a copy a browser downloaded. `OFFERS_MOVE` in the Launcher's `src/app/lib/applications-folders.ts` decides it: set it to `true` for good once every step holds, and leave it `false` otherwise, so that the words that say what to do by hand stay.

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
   node src/app/cli.ts create-key --private-key ~/perihelion-trial/first.key
   node src/app/cli.ts create-key --private-key ~/perihelion-trial/spare.key
   export PERIHELION_STAGE_VERSIONS=http://localhost:8000/stage-versions.json
   export PERIHELION_LAUNCHER_VERSIONS=http://localhost:8000/launcher-versions.json
   export PERIHELION_VERSION_KEYS=<the first public key>,<the spare public key>
   ```

3. Package the newer Launcher and sign it into a list of its own:

   ```sh
   npm run package
   mv packaged/perihelion-launcher-0.1.1.tar.gz ~/perihelion-trial/files/
   node src/app/cli.ts sign-launcher-version --new-list \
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

Not found: Apple's own note on translocation ([a forum post](https://developer.apple.com/forums/thread/724969) behind a check for browsers), and any document of Apple's on `com.apple.provenance`.
