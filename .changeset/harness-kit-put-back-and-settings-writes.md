---
'@microeinhundert/harness-kit': patch
---

The session state sweep puts a set-aside entry back where it was even when a folder of the same name was created meanwhile: it moves the entries one by one instead of failing on a non-empty folder. A settings file that is a dangling symbolic link is written at the path the link names (the folder is made first), and a settings file that changed while `harness-kit settings sync` ran is reported as its own failure that says to run the sync again, instead of as an unreadable file. The marks of a shell command's written files read their modification times with a bounded number of reads at once (16) rather than all together, so a command that writes hundreds of files no longer opens them all in one burst. The atomic write no longer leaves its temporary file behind when the write fails after the file was created, and the source hashes that a build compares leave out symbolic links below a source, whatever they name.
