# @microeinhundert/owner-dashboard-cli

This package contains `dashboard`, the command line of the [Dashboard](../../README.md). It prepares the upload of the page. The package is private.

## Usage

Run it in any folder of the repository:

```sh
npx --no-install dashboard prepare
```

It runs the checks of the page, builds it, and prints what the upload needs: the page's address, the commit as the version's label, and each file with the path it is served at and its SHA-256. [Uploading the page](../../docs/uploading.md) says what a session does with it. `--trial` prepares the same files for the private trial page.

## Reference

- **The address.** `prepare` reads the ID of the page from `~/.config/owner-dashboard/page`, and the one of the trial page from `~/.config/owner-dashboard/trial-page`. Each file holds one line. They stand outside the repository, since it is public.
- **What stops it.** Work that is not committed, a check that fails, an address that is missing or is no ID, and files beyond the limits of an upload: 256 files, 32 MiB a file and 64 MiB in all. The message says what to do.
