# Uploading the page

Read this before you upload the Dashboard. Only a Claude session signed in as the owner can do it, in the desktop app, with the tools of `claude-artifacts`. Nothing here names the address of the page: it stands in `~/.config/owner-dashboard/`, and it never goes into the repository, an issue or a pull request.

Upload to the trial page first (`--trial`), which holds invented data alone. The page of the owner follows, from `main`.

1. **Prepare.** `npx --no-install dashboard prepare` checks and builds the page, and prints the `slug`, the `label` and the `files`. It takes about a minute, so run it in the background. Where it refuses, do what it says.
2. **Compare with what is live.** `get_artifact` gives the live version, `list_files` its files with their SHA-256. When every file is there with the same SHA-256, the page is live already: stop.
3. **Ask the owner.** For the page of the owner alone: show them what changes, in pictures, and wait for their yes. A yes to an earlier upload does not count.
4. **Upload.** `publish_files` with the printed `slug`, `label` and `files` (without their `sha256`), the live version as `base_version`, and `mode: "replace"`, which removes the files that are no longer used. Pass neither a title nor a contract, so both stay. What is stored for the page, and who may read it, stays too.
5. **Prove it.** `list_files` gives the same SHA-256 for every file. Then look at the page in the Artifacts pane (`preview_list` gives its `serverId` for a screenshot): the text is set in its typeface, the documents are shown, and one that a session writes appears without a reload. Press nothing on the page of the owner, since a tick is their word.

To go back, prepare and upload the commit that the label of the earlier version names.

## A trial page

Where `~/.config/owner-dashboard/trial-page` is missing, make one: publish any small page without a `slug`, give it the database with `declare_capabilities` (`{"db": {"rules": [{"path": "", "read": "admin", "write": "admin"}]}}`), and write its `slug` into that file. Fill it with the invented documents of [`example-documents.ts`](../apps/page/.storybook/example-documents.ts), and never with a stored one.
