# Make a Mac lighter under many agents

These steps move agent worktrees to a volume of their own, where macOS keeps no search index and no stored event log, and out of the folder that your editor and other tools watch. You run them yourself: they change the Mac, not the repository.

**Before you start**

- You need an administrator account. Do steps 3 to 5 while no agent is running.
- The commands were checked against the manual pages of macOS 15.7.2 and Claude Code 2.1.358. None of the commands that change something has been run on this Mac yet, so do the check at the end of each step.
- Replace `<main checkout>` with the absolute path of the repository's main folder, and `<projects folder>` with the folder you keep repositories in.

## What each step is worth

_Measured_ means read on this Mac on 28 December 2026. _Expected_ means it follows from the documentation but nobody has timed it.

| Step                                                                                 | Gain                                                                            | Kind                                             |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------ |
| [1. Remove finished worktrees](#1-remove-finished-worktrees)                         | About 1.8 GB for each one                                                       | Measured                                         |
| [2. Keep Spotlight out of your projects](#2-keep-spotlight-out-of-your-projects)     | Installs in the main checkout and in other projects are no longer indexed       | Expected; that they are in the index is measured |
| [3. Create the volume](#3-create-the-volume)                                         | None by itself. It makes steps 4 and 5 possible and can cap what worktrees take | Expected                                         |
| [4. Switch off indexing and the event log](#4-switch-off-indexing-and-the-event-log) | No index and no stored log for files in worktrees                               | Expected                                         |
| [5. Create worktrees on the volume](#5-create-worktrees-on-the-volume)               | Tools that watch the main checkout stop receiving every file of every install   | Expected                                         |
| [6. Leave worktrees out of Time Machine](#6-leave-worktrees-out-of-time-machine)     | Nothing until you set up a backup disk: this Mac has none                       | Measured (`tmutil destinationinfo`)              |

What the numbers behind it say:

- During one `npm ci` in a worktree, the file-event daemon `fseventsd` used 91% of a core (measured, issue #3348). With no install running it used between 0.1% and 8.6% in five samples over half a minute.
- In the same five samples, Spotlight's `mds_stores` used between 15% and 84% of a core. What it was indexing is not known.
- How much of the 91% is writing the log (step 4) and how much is sending events to watchers (step 5) is not known. To find out what the steps bring, open Activity Monitor during an `npm ci` before and after, and compare `fseventsd`, `mds` and `mds_stores`.

**What these steps don't do.** One `fseventsd` serves every volume, so an install still gives it work. The install itself, which used 106% of a core in the same measurement, doesn't get faster by these steps alone.

## 1. Remove finished worktrees

You get their disk space back, and later steps have less to move over. Before this step the Mac had 21 worktrees beside the main checkout and 17 GB free.

**Risk:** `git worktree remove --force` deletes uncommitted work. Look at each worktree first; without `--force`, git [refuses to remove one that isn't clean][git-worktree].

```sh
cd "<main checkout>"
git worktree list
git -C "<worktree path>" status --short
git worktree remove "<worktree path>"
```

If git says the worktree is locked, an agent started in it. Make sure that agent has ended, then run `git worktree unlock "<worktree path>"` and remove it.

**Check:** `git worktree list` no longer shows it, and `df -g /System/Volumes/Data` shows more free space.

**Undo:** the branch is still there. `git worktree add "<worktree path>" <branch>` brings the worktree back, without its installed packages and without what wasn't committed.

## 2. Keep Spotlight out of your projects

Spotlight stops indexing your repositories, with the `node_modules` of each one.

Spotlight knows 776 `package.json` files in the main checkout's `node_modules` alone, and 2,132 below the folder that holds all repositories (measured with `mdfind`). It returns none from `.claude/worktrees`, nor from `.agents`, another folder whose name starts with a dot. So the worktrees where they are now probably cost Spotlight little, and it's the main checkout and your other projects that this step helps.

**Cost:** Spotlight no longer finds files in that folder. `git grep`, editors and agents search without it.

1. Open **System Settings** and click **Spotlight** in the sidebar.
2. Click **Search Privacy** in the lower right.
3. Click the **Add** button, select `<projects folder>` and confirm.

These are [Apple's steps for a folder or a disk][spotlight-privacy], from its guide for macOS 27; another version may name the button [**Spotlight Privacy**][spotlight-rebuild]. There is no command for a folder: `mdutil` works on [mounted volumes][man-mdutil], and on a folder it answers `Error: unknown indexing state` (measured).

**Check:** this prints `0`, if need be after a few minutes:

```sh
mdfind -onlyin "<projects folder>" -count 'kMDItemFSName == "package.json"'
```

**Undo:** select the folder in the same list and click the **Remove** button. Spotlight then [indexes it again][spotlight-rebuild].

## 3. Create the volume

You get a volume named `Worktrees` at `/Volumes/Worktrees`. It has no fixed size: volumes in one container [share its free space][man-diskutil], so this neither splits the disk nor adds room to it.

**Cost and risk**

- The volume isn't encrypted with your login password, unlike your home folder. On a Mac with hardware encryption the data is still [encrypted at rest][man-diskutil], but it needs no password to mount. Keep secrets such as `.env` files off it. Adding `-passprompt` to the command encrypts it with a passphrase of its own; it then has to be unlocked before agents can use it.
- The quota is a hard limit. An agent that reaches it gets a "no space left" error, while the rest of the Mac keeps working. `diskutil` has no command to change it later, so a different quota means a new volume.

**Read the two values you need:**

```sh
diskutil info -plist / | plutil -extract APFSContainerReference raw -
diskutil apfs list | grep 'Name: *Data'
```

The first prints the container, `disk3` on this Mac. The number can differ after a restart, so read it each time. The second shows whether your main volume tells upper case from lower case: `Data (Case-insensitive)` here, which is the format `APFS`. If yours says `Case-sensitive`, write `"Case-sensitive APFS"` in its place below. The format is [permanent][man-diskutil], and a different one would let files differ by case in one place and collide in the other.

**Create it:**

```sh
sudo diskutil apfs addVolume disk3 APFS Worktrees -quota 80g
sudo chown "$(id -un):staff" /Volumes/Worktrees
```

- **Quota, 80 GB:** an estimate, about twice what the installs of 21 worktrees take. Choose more if agents build native code there. It protects you only while more than that is free; with less, the disk fills up first.
- **No reserve:** a [reserve][man-diskutil] sets space aside for this volume at the cost of the others, which a disk this full can't spare.

**Check:** `diskutil info /Volumes/Worktrees` shows `Mounted: Yes`, `Owners: Enabled` and `File System Personality: APFS`. Restart once and look again: agents need the volume to be there before they start.

**Undo:** this deletes everything on the volume. First undo step 5, or Claude Code can't create worktrees any more, and remove the volume's worktrees as in step 1. Read the name in the output before you run the second command.

```sh
diskutil info /Volumes/Worktrees | grep -E 'Device Identifier|Volume Name'
sudo diskutil apfs deleteVolume "<device identifier>"
```

## 4. Switch off indexing and the event log

macOS writes neither a search index nor a history of file events for the worktrees. The indexing part matters more than it did: files in `.claude/worktrees` don't show up in Spotlight, but on a volume of their own they are no longer below a folder whose name starts with a dot, so expect Spotlight to index them.

**Cost:** Spotlight doesn't find files on the volume. A program can't ask which files changed there while it wasn't running, and has to look through the folder instead.

```sh
sudo mdutil -i off /Volumes/Worktrees
sudo mkdir -p /Volumes/Worktrees/.fseventsd
sudo touch /Volumes/Worktrees/.fseventsd/no_log
sudo diskutil unmount /Volumes/Worktrees
sudo diskutil mount Worktrees
```

`mdutil -i off` [sets the indexing status of a volume][man-mdutil], and the empty `no_log` file is [Apple's way to switch off the event log of one volume][fsevents-no-log]. Mounting the volume again makes sure that macOS reads the file; Apple doesn't say when it does.

**Check**

- `mdutil -s /Volumes/Worktrees` says that indexing is disabled. Look again after a restart.
- After the first `npm ci` on the volume, `sudo ls -A /Volumes/Worktrees/.fseventsd` shows `no_log` and no growing list of other files. The main volume's folder holds about 18,700 entries (measured).

**Undo**

```sh
sudo mdutil -i on /Volumes/Worktrees
sudo rm /Volumes/Worktrees/.fseventsd/no_log
sudo diskutil unmount /Volumes/Worktrees
sudo diskutil mount Worktrees
```

### What `no_log` stops, and what it doesn't

It stops the stored history. Apple describes it under ["Preventing File System Event Storage"][fsevents-no-log], and the message for it in `fseventsd` on this Mac reads `Logging disabled (no_log) completely for device`.

It isn't expected to stop live events. Apple's interface treats the stored ("historical") events and the ones that arrive while a program listens as [two separate things][fsevents-header], but no Apple page says outright that live events go on under `no_log`. To see for yourself, run this, create a file on the volume from a second Terminal window, and stop it with Control-C:

```sh
node --input-type=module -e 'import { watch } from "node:fs"; watch("/Volumes/Worktrees", { recursive: true }, (event, file) => console.log(event, file));'
```

Node [uses the same event service for folders][node-watch] (under "Availability" of `fs.watch`), so a printed line means live events arrive.

The stored history is what [Apple's backup technology is built on][fsevents-overview], and the Spotlight server on this Mac keeps track of it too. Neither matters on a volume that is neither indexed nor backed up. Don't put a `no_log` file on your main volume.

### Can a folder be hidden from tools that watch its parent?

No, not from the outside. A program can leave out [up to eight folders][fsevents-header] from what it watches, but only in its own code; none of the Apple documents cited here has a setting, a marker file or a command that does it for other programs. What helps is that the worktrees no longer lie below a watched folder, which is step 5.

For the same reason, don't mount the volume at `.claude/worktrees`. The files would be on another volume but still below the main checkout.

### Why not `.metadata_never_index`

You may read that an empty file of this name keeps Spotlight away. The Spotlight server on macOS 15.7.2 still contains the name, but no Apple document was found that says what the file does or whether it still works. `mdutil` and **Search Privacy** are documented.

## 5. Create worktrees on the volume

Editors, code indexes and development servers that watch the main checkout no longer hear about every file an agent installs. This needs two settings, because the desktop app and Claude Code itself each create worktrees: 14 of the 21 worktrees here were made for subagents (their names start with `agent-`), which the desktop app's setting isn't documented to cover.

**What changes for you**

- **Clean-up is yours.** Claude Code normally removes a subagent's worktree when nothing changed in it. It [keeps those a hook created][hook-remove], so remove them as in step 1.
- **Perhaps one more question.** Claude Code [asks for your approval][worktrees-enter] when a session moves into a worktree outside `.claude/worktrees/`. Whether it also asks for one the hook has just made is not documented.
- **A bit more to read for subagents.** A subagent skips the worktree's own `CLAUDE.md` [only in the default location][worktrees-subagents], so expect it to load that file as well.
- **The volume has to be mounted.** While it isn't, don't run `git worktree prune`: git takes the worktrees for deleted and forgets them. By itself git waits [three months][git-gc] before it does.

### In the desktop app

Open **Settings > Code** (or **Settings > Claude Code**) and set [**Worktree location**][desktop-location] to `/Volumes/Worktrees`. This holds for sessions you start with **Worktree** turned on.

### For subagents and the command line

Claude Code has no setting for this place: [`worktree.location`][worktree-location] is read only by the desktop app, for sessions on a remote machine. What it does have is a [`WorktreeCreate` hook][hook-create], which takes over creating the worktree and tells Claude Code where it is.

1. Save this as `~/.claude/worktree-create.sh`:

   ```sh
   #!/bin/sh
   # Creates a worktree on the Worktrees volume and prints its path, which Claude Code reads.
   set -eu

   volume="/Volumes/Worktrees"
   name=$(jq -er .name)
   folder=$(printf '%s' "$name" | tr / +)
   worktree="$volume/$folder"

   if ! mount | grep -q " on $volume ("; then
     echo "$volume is not mounted" >&2
     exit 1
   fi

   if [ ! -e "$worktree/.git" ]; then
     git -C "$CLAUDE_PROJECT_DIR" worktree add -b "worktree-$folder" "$worktree" origin/HEAD >&2
   fi

   echo "$worktree"
   ```

2. Try it by hand. It prints `/Volumes/Worktrees/hook-test`; the last two lines clean up.

   ```sh
   cd "<main checkout>"
   echo '{"name":"hook-test"}' | CLAUDE_PROJECT_DIR="$PWD" sh ~/.claude/worktree-create.sh
   git worktree remove /Volumes/Worktrees/hook-test
   git branch -D worktree-hook-test
   ```

3. In `<main checkout>/.claude/settings.local.json`, add `hooks` beside what is there:

   ```json
   {
     "hooks": {
       "WorktreeCreate": [
         {
           "hooks": [
             {
               "type": "command",
               "command": "sh \"$HOME/.claude/worktree-create.sh\""
             }
           ]
         }
       ]
     }
   }
   ```

4. Start a new session.

The script starts each worktree from the default branch as your Mac last fetched it, which Claude Code [does by default too][worktrees-base]; unlike Claude Code, it doesn't fetch first. It also doesn't copy the files named in a `.worktreeinclude`, which the repository doesn't have.

**Nothing in the repository has to change** for this to work. The hook belongs in your local settings and not in `harness.config.ts` or `.claude/settings.json`, because those also apply on machines that have no such volume. Agents may not edit any of these files, so this edit is yours. One document should follow: [Worktree agents](agents/worktree-agents.md) tells agents to run `git worktree prune` after removing a worktree, and has to add that the volume must be mounted.

**Check:** ask Claude to run a subagent in a worktree of its own, then run `git worktree list`. The new one starts with `/Volumes/Worktrees/`. Start a desktop session with **Worktree** on and look again: the documentation doesn't say whether the hook runs for those, but both settings lead to the same volume.

**Undo:** remove the `hooks` entry, and set **Worktree location** back to its default. Existing worktrees keep working where they are.

### Bring the old worktrees over

Finish the work in them and remove them as in step 1. Don't use `git worktree move`: it [renames the folder][git-move], which macOS can't do between two volumes. To keep one, commit its work, remove it, and add it again:

```sh
git worktree remove "<worktree path>"
git worktree add "/Volumes/Worktrees/<name>" <branch>
npm ci --prefix "/Volumes/Worktrees/<name>"
```

### What stays the same

- **git:** history, branches and each worktree's index stay in the main checkout's `.git` folder. Commits work as before.
- **`npm ci`:** npm unpacks each package from its cache in your home folder and doesn't link to it, so an install takes the same space on either volume (read in the code of npm 11.21.3).
- **Turborepo:** worktrees [share the main checkout's cache][turbo-worktrees] wherever they are, as long as `turbo.json` sets no `cacheDir`, which it doesn't.
- **Copies between the volumes take full space.** Hard links and space-saving clones [work only within one volume][man-clonefile], even when two volumes share a container.

## 6. Leave worktrees out of Time Machine

Skip this until you set up a backup disk. No Apple page was found that says whether Time Machine includes an additional internal volume by default, so check rather than assume.

**Cost:** uncommitted work in a worktree is in no backup.

```sh
sudo tmutil addexclusion -v /Volumes/Worktrees
```

`-v` is [the only supported way to exclude a volume][man-tmutil]. It needs Full Disk Access for Terminal, under **System Settings > Privacy & Security**.

**Check:** `tmutil isexcluded /Volumes/Worktrees` prints `[Excluded]`.

**Undo:** `sudo tmutil removeexclusion -v /Volumes/Worktrees`

## Other things that read files

The malware check XProtect is the only other reader of files found in Apple's documentation. It [scans apps when they first start or have changed][xprotect], not every file that is written. No documented way was found to leave out a volume, so there is no step for it here.

## If something goes wrong

- **"/Volumes/Worktrees is not mounted".** Run `diskutil mount Worktrees`. If the volume is encrypted, run `sudo diskutil apfs unlockVolume "<device identifier>"`.
- **"a branch named 'worktree-…' already exists".** An earlier worktree of that name was removed and its branch stayed. Delete it with `git branch -d worktree-<name>`, which refuses if it holds unmerged work, or use another name.
- **"No space left on device" while the Mac has room.** The volume has reached its quota. Remove finished worktrees.
- **Worktree creation fails with a message about a symlink.** Claude Code [refuses a `.claude/worktrees` that is a symlink][worktrees-symlink]. Remove the symlink and use the hook.
- **Git no longer lists a worktree that is still on the volume.** It was pruned while the volume was away. Your files are still there. Copy uncommitted changes elsewhere, then add the branch again under a new folder name.

## If you don't want the hook

Clone the whole repository onto the volume and work there: `git clone <repository URL> "/Volumes/Worktrees/<repository>"`. Its `.claude/worktrees` is then on the volume too, without index and log, and nothing has to be configured. You lose the gain of step 5, since the worktrees are again below the folder your tools watch, and you leave the old checkout's sessions and local settings behind.

[desktop-location]: https://code.claude.com/docs/en/desktop#run-a-session-in-its-own-worktree
[fsevents-header]: #sources
[fsevents-no-log]: https://developer.apple.com/library/archive/documentation/Darwin/Conceptual/FSEvents_ProgGuide/FileSystemEventSecurity/FileSystemEventSecurity.html
[fsevents-overview]: https://developer.apple.com/library/archive/documentation/Darwin/Conceptual/FSEvents_ProgGuide/TechnologyOverview/TechnologyOverview.html
[git-gc]: https://git-scm.com/docs/git-config#Documentation/git-config.txt-gcworktreePruneExpire
[git-move]: https://github.com/git/git/blob/v2.50.1/builtin/worktree.c#L1273
[git-worktree]: https://git-scm.com/docs/git-worktree
[hook-create]: https://code.claude.com/docs/en/hooks#worktreecreate
[hook-remove]: https://code.claude.com/docs/en/hooks#worktreeremove
[man-clonefile]: #sources
[man-diskutil]: #sources
[man-mdutil]: #sources
[man-tmutil]: #sources
[node-watch]: https://nodejs.org/api/fs.html
[spotlight-privacy]: https://support.apple.com/guide/mac-help/prevent-spotlight-searches-specific-folders-mchl1bb43b84/mac
[spotlight-rebuild]: https://support.apple.com/en-us/102321
[turbo-worktrees]: https://turborepo.dev/docs/crafting-your-repository/caching#git-worktree-cache-sharing
[worktree-location]: https://code.claude.com/docs/en/settings-reference#worktree-location
[worktrees-base]: https://code.claude.com/docs/en/worktrees#choose-the-base-branch
[worktrees-enter]: https://code.claude.com/docs/en/worktrees#ask-claude-to-create-a-worktree
[worktrees-subagents]: https://code.claude.com/docs/en/worktrees#isolate-subagents-with-worktrees
[worktrees-symlink]: https://code.claude.com/docs/en/worktrees#worktree-creation-fails-on-a-symlinked-path
[xprotect]: https://support.apple.com/guide/security/protecting-against-malware-sec469d47bd8/web

## Sources

The links lead to the pages of Apple, Anthropic, git, Node and Turborepo. These are on the Mac itself:

- **Volumes, quota, reserve, format, encryption:** `man diskutil`, under `apfs` and `addVolume`.
- **Indexing:** `man mdutil`.
- **Backup exclusions:** `man tmutil`, under `addexclusion`.
- **Links and clones between volumes:** `man 2 clonefile` and `man 2 link`, both under `EXDEV`.
- **Stored and live events, and the limit of eight folders:** `FSEvents.h` in Xcode's macOS SDK, at `FSEventsCopyUUIDForDevice` and `FSEventStreamSetExclusionPaths`.
- **What the daemons contain:** `strings` on `fseventsd` and `mds` of macOS 15.7.2.
