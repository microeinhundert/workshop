# @microeinhundert/owner-dashboard-cli

This package contains `dashboard`, the command line of the [Dashboard](../../README.md). It checks what a session stores, holds the page against GitHub and prepares the upload of the page. The package is private.

## Usage

Run it in any folder of the repository. With `--trial`, each command works for the private trial page.

```sh
npx --no-install dashboard write merges/basket '{"state":"ready"}' --if-version 2
```

It checks a change and prints the arguments of `db_write` that store it. `dashboard compare` does the same for everything on which the page and GitHub differ. [Writing the Dashboard](../../docs/writing.md) says when a session uses which.

```sh
npx --no-install dashboard prepare
```

It runs the checks of the page, builds it, and prints what the upload needs: the page's address, the commit as the version's label, and each file with the path it is served at and its SHA-256. [Uploading the page](../../docs/uploading.md) says what a session does with it.

## Reference

- **The address.** Every command reads the ID of the page from `~/.config/owner-dashboard/page`, and the one of the trial page from `~/.config/owner-dashboard/trial-page`. Each file holds one line. They stand outside the repository, since it is public.
- **The keeper.** `bin/dashboard-keeper` is an external Policy of the harness. After a command that changes what the owner sees, such as a merge, it reminds the session to store it. At the end of a turn it holds the session once for what it has not stored. It keeps that in `~/.config/owner-dashboard/unstored/`, and it is silent on a machine without the address of the page.
- **What stops an upload.** Work that is not committed, a check that fails, an address that is missing or is no ID, and files beyond the limits of an upload: 256 files, 32 MiB a file and 64 MiB in all. The message says what to do.
