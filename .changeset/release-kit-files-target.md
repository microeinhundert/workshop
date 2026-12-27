---
'@microeinhundert/release-kit': minor
---

A new target kind, `files`, attaches files to a version's GitHub Release: one file as it is, or files and folders packed into a `.tar.gz`. The release workflow builds them in its build job or, with `builder: { runsOn }`, in a job on a macOS or Linux runner you name. A file only a person's machine can build (`builder: 'person'`) is attached with the new command `release-kit attach`, and the release stays a draft until every file is there. A `files` target stands alone or beside an npm or a Pages target of its workspace, and `release-kit status` says what each unfinished version still waits for.

The reusable workflow changes with it: a `files` job builds the files that name a runner, `build-setup` runs in every job that builds, the new `build-timeout` input sets how many minutes each of them may take (60 where left out), and the `reject` input also gives up a version of files. Run `npx release-kit workflow` after the update to write the new copy and commit it; every release run fails until the copy matches.
