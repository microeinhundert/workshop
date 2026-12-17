# Deploy and update ChatGPT Sites

Deploy `projects/studio/apps/site/` from a standalone Sites source checkout with its workspace
packages vendored. The GitHub repository and Sites source repository are separate;
a GitHub commit or release alone does not publish the Site. Initial setup and
updates use the same build process; updates retain the existing identity, audience,
storage bindings and secrets.

## Select the Site

Read `projects/studio/apps/site/.openai/hosting.json` and resolve its `project_id` with Sites
`get_site`. The configured Studio URL is
<https://flux-compose-studio.freecoast8.chatgpt.site>.

For a separate installation, register a private Site and save its returned project
ID. Copy identifiers exactly from Sites and Plugin Creator responses. Keep the
hosting project ID, plugin `.app.json` binding, plugin manifests and Site URL
consistent. The Site project ID, app ID and plugin ID are distinct identifiers.

## Prepare the source

1. Use the repository's `.node-version` and npm version allowed by `devEngines`.
   Fetch the intended GitHub revision, resolve its full SHA and check it out in a
   clean monorepo worktree. For example, from an existing clone:

   ```sh
   git fetch origin main
   git rev-parse 'origin/main^{commit}'
   git worktree add --detach /absolute/path/release-source <resolved-full-sha>
   cd /absolute/path/release-source
   git rev-parse HEAD
   git status --porcelain --untracked-files=all
   ```

   Confirm `HEAD` matches the recorded SHA and status is empty. Run every source
   check, export, vendoring command and plugin staging operation from this same
   worktree. Preparation copies workspace packages from its own working tree,
   including untracked, non-ignored files; exporting one revision while vendoring
   another does not deploy the recorded revision. Keep it clean and unchanged
   through packaging; store release staging files and archives outside it.

2. Obtain the Site's source write credential and use the Sites source helper to
   open its repository in a separate checkout. Retain the returned source result
   for packaging. Pass credentials through hidden stdin, never files or command
   arguments.
3. Replace the previous application source in the returned standalone checkout
   before exporting. Review `git status --short` and `git ls-files` there, and
   preserve any uncommitted work separately. Remove only the reviewed tracked
   application files, including the previous `vendor/` tree; also remove any
   remaining ignored build output and dependency caches under `dist/`,
   `node_modules/` and `vendor/`. Preserve `.git`, helper state (`.sites-*`,
   `.agents/`, `.codex/`), and ignored local secret/configuration files such as
   `.env`. Never apply this cleanup to the monorepo or use a blanket directory
   deletion or `git clean -fdx`.

   Export `git archive HEAD:projects/studio/apps/site` from the clean release worktree into this
   checkout. Archive extraction overwrites files but does not delete files removed
   upstream: skipping cleanup can publish obsolete modules or vendored packages.
   Do not copy the monorepo's `.git` directory. Inspect the resulting source diff
   against the intended export before preparing it.

   Keep `node_modules` in `projects/studio/apps/site/.gitignore`: the standalone checkout does not
   inherit the monorepo root's ignore rules. Installed dependencies, including a
   `node_modules` symlink, must stay out of the source commit. If a local publish
   commit contains dependencies, stop the upload and reopen the same Site in a
   fresh checkout before exporting again; do not retry that dependency-filled
   commit or force-push over the remote history.

   The archive's `.openai/hosting.json` names the configured Studio's project ID.
   When deploying a separate installation, set its `project_id` to the selected
   Site's ID before running any Sites helper; otherwise the build and publication
   target the configured Studio.

4. From the **monorepo root**, install dependencies, validate the source and prepare
   the standalone checkout:

   ```sh
   npm ci
   npm run check
   node projects/studio/packages/sites-checkout/src/app/cli.ts /absolute/path/to/sites-checkout
   ```

   Preparation copies transitive workspace packages into `vendor/`, rewrites local
   dependencies and creates the standalone lockfile. Keep these prepared files in
   the Sites checkout rather than committing them into `projects/studio/apps/site/`.

5. From the **Sites checkout**, run the Sites `install-dependencies.mjs` helper.
   Installation patches TypeScript and generates the Site's CSS typings; the build
   generates the vendored UI package's typings.

Run Sites helpers from the standalone checkout. Before packaging, confirm the
release worktree still has the recorded `HEAD` and an empty Git status. Require
successful CI and Studio workflow runs (`.github/workflows/studio.yml`) for that
same GitHub SHA, including the Studio workflow's standalone Sites checkout job; do not substitute a green result from another revision.

### Source-helper invocation

`<sites-plugin-root>` is the installed Sites plugin directory containing `scripts/`
and `skills/`. Follow its installed Sites skill for the current tool contract.
From the standalone checkout, launch:

```sh
node <sites-plugin-root>/scripts/site-workflow.mjs --project-id <selected-project-id>
```

Use a TTY. After `Ready for Site workflow JSON on stdin (input is hidden).`, send
one newline-terminated JSON object through hidden stdin. Construct it in session
memory; never put credentials in command arguments, files or printed output.

| Input         | Opening the Site source                                                                           | Packaging the prepared checkout                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `credential`  | Complete credential object from `create_source_repository_write_credential` for the selected Site | Same object, refreshed if expired                                                                                         |
| `source`      | Omit                                                                                              | Complete successful opening result, including its returned `checkout_path`                                                |
| `commands`    | Omit                                                                                              | Ordered argument arrays: `["node", "<sites-plugin-root>/scripts/build-site.mjs"]`, then `["npm", "run", "test:artifact"]` |
| `archivePath` | Omit                                                                                              | Absolute tar archive path outside both the Site checkout and release worktree                                             |

Resolve placeholder paths before constructing the command arrays. Opening may
select a nested checkout: use the returned path for all subsequent source edits
and helpers. Wait for exit code zero and retain the final JSON result. The helper
owns commit, push and archive creation; a failed command is not a packaged release.
For `auth_mode: work_proxy`, pass the returned credential unchanged; do not add a
token or configure a separate authentication header.

### Registry access during preparation

Both `npm ci` and checkout preparation need access to the configured npm registry.
Preparation runs npm to resolve the standalone lockfile, even after it has printed
the vendored package names. In a restricted execution environment, allow registry
access for preparation and the Sites dependency installer as well as the initial
install. If preparation stalls or reports a registry/network error, stop that
invocation, restore network access and rerun it against the same checkout. Do not
run two installers concurrently, discard the checkout or change dependency
versions to work around an access restriction.

## Configure hosting

Ensure `.openai/hosting.json` declares the D1 binding `DB`, R2 binding `BUCKET`
and `mcp` capability. Read the existing hosted environment configuration first;
masked secret values do not mean they are missing. For initial setup only,
configure any missing hosted secrets:

- `CREDENTIAL_ENCRYPTION_KEY`: 32 hexadecimal characters for AES-128 or 64 for
  AES-256. `openssl rand -hex 32` generates a 64-character key.
- `MIGRATION_TOKEN`: the token used by the database initialization command.

`STUDIO_ORIGIN` is the Site's own URL, the origin of the MCP Apps widget's frame
(`_meta.ui.domain` of the widget resource). Set it as a hosted setting to the URL
of this installation, such as `https://<site>.chatgpt.site`; without it the Worker
uses the URL of the first deployment, so a separate installation must set it. A
value that is not an `https://` origin fails `resources/read` of the widget. The
widget opens the Download and Details links of a result card only on this origin,
and the server builds them on the origin of the request, so the two must be equal
(they are on Sites).

The Snapshot Finder's provider settings are optional. The Worker starts and
serves every other page without them, and the gallery names each missing one
([Settings](../apps/site/README.md#settings)). Set them as hosted secrets
when the provider is wanted:

- `WIKIMEDIA_USER_AGENT`: required for Wikimedia Commons, the finder's main
  source. It names the client and how to reach its operator, as Wikimedia's
  User-Agent policy asks. Without it, Commons is listed as not configured, and
  the gallery stays empty, because Openverse's photographs carry no capture date.
- `OPENVERSE_CLIENT_ID` and `OPENVERSE_CLIENT_SECRET`: optional, both or neither.
  With them, Openverse is searched as a registered client with higher limits;
  without them, it is searched anonymously.
- `FLICKR_API_KEY` and `FLICKR_KEY_USE_CONFIRMED=true`: optional. Flickr stays
  off, and makes no request, until both are set. Set the second only once the
  key's terms permit this use.

`SENTRY_DSN` is optional: set it as a hosted secret to the DSN of a Sentry
project to send each request's spans, logs and defects there. Without it the
Worker sends nothing; a malformed DSN is logged as
`studio_telemetry_misconfigured` and sends nothing.

Set `SENTRY_ENVIRONMENT=production` as a hosted setting to label this installation's
traces, logs and errors. Use `development` locally; when unset, telemetry has no
environment label.

Provider responses are cached with the Workers Cache API, which stores only on a
Worker served from a custom domain or route. On `*.workers.dev`, every lookup
misses, and behind Cloudflare Access the Cache API is not available. It has not been verified whether the
hosted Sites domain keeps the cache.

On updates, leave existing secrets unchanged. In particular, replacing
`CREDENTIAL_ENCRYPTION_KEY` prevents decryption of saved BFL credentials; a lost
key must be recovered from its secure backup, not replaced as routine setup.
Retain both secrets in an owner-controlled password manager or secret manager;
session memory and the masked hosting settings are not recoverable backups.
Keep secrets out of source files, the hosting manifest, release records and logs.

If only `MIGRATION_TOKEN` is lost, the owner can deliberately rotate it: generate
a strong random token, retain it securely, update only that key as a hosted secret,
and redeploy the current saved Site version to apply the new environment revision.
Verify it with the read-only hosted database status command below. Rotation does
not reset migration history or require changing the encryption key. Ordinary
deployments do not rotate either secret.

## Build and publish

Use the Sites source helper to run these commands in order in the prepared checkout:

1. `node <sites-plugin-root>/scripts/build-site.mjs`
2. `npm run test:artifact`

Package after both pass. Pass the helper's returned `project_id`, pushed
`commit_sha` and unchanged archive path to the Sites publication tool. The source
commit belongs to the Sites repository and can differ from the GitHub revision.

Record the previous successful saved version and plugin release before publishing.
For verified owner-only access, use `save_version_and_deploy_private`; otherwise
use the publication action appropriate to the Site's access policy, preserving the
audience. For an already saved version, deploy that version instead of saving it
again. Retain the returned version ID, deployment ID, environment revision and URL
alongside the GitHub SHA and pushed Sites source SHA; these identify different
things. Never record credentials with them.

Follow the installed Sites skill's asynchronous-publication contract. `pending`,
`building` and `publishing` are not success, even if a URL is returned. Retain the
operation and report it as still publishing; when checking status is supported or
requested, use the exact returned project and deployment IDs. Continue database
and plugin release steps only after publication is confirmed `succeeded`.

### Recover an interrupted or failed publication

- After an interrupted call or pending result, reconcile that deployment's status
  before starting another publication. A timeout alone does not prove failure.
- If an error includes `saved_version_id`, retain and deploy that saved version;
  do not upload and save the same archive again. Keep the archive unchanged until
  saving succeeds. If source or build inputs change, rebuild and package again.
- For terminal failure, inspect the returned error and available deployment logs,
  correct its cause, and retry the failed step against the same Site. Refresh an
  expired source credential rather than creating another Site. A rejected source
  push requires reconciling remote changes and rebuilding before publication.

## Initialize or migrate the database

Set `STUDIO_SITE_URL` to the selected Site's returned production URL,
`STUDIO_SITES_BYPASS_TOKEN` to its `siwc_bypass_bearer_token` from `get_site`, and
`MIGRATION_TOKEN` to the securely retained hosted secret through the process
environment. The CLI adds the Sites `Bearer` scheme itself. Never print the
environment or embed token values in a logged command. From
`projects/studio/apps/site/` in the monorepo, run:

```sh
npm run db -- migrate --target hosted
npm run db -- status --target hosted
```

The migration command calls `/admin/migrate` and applies pending migrations;
the status command lists applied and pending migrations. User-data routes return
503 until required migrations are applied. Require successful status with no
pending migrations before releasing matching plugin skills or declaring the
update complete. See
[the database architecture decision](adr/0001-records-in-d1-with-a-studio-migrator.md).

### Recover a migration or partial-release failure

If migration fails or the client times out, inspect Worker errors and read hosted
migration status before retrying; a lost response may hide completed work. Each
migration and its ledger entry are atomic, but the whole sequence is not: earlier
migrations can remain applied when a later one fails. Fix the reported cause and
rerun `migrate` to apply only pending migrations, then verify status again. Do not
delete ledger rows, reset the database or rerun migrations concurrently.

Keep the previous plugin release while the Site or database is unhealthy. If the
Site and database succeed but plugin publication fails, retry only the plugin
update after reconciling its current release; do not redeploy or remigrate a
healthy Site merely to repeat the skill upload. Report which components succeeded
and which remain incomplete.

Redeploying a previous Site version changes code, not D1 data or R2 objects. Before
rolling back, verify that version works with every migration already applied and
the retained plugin's tool contract. There is no down-migration command. Prefer a
forward fix when schema compatibility is uncertain; data restoration requires a
separate, verified backup and recovery plan. Preserve existing bindings, audience
and encryption key through any recovery.

## Connect the plugin

Publishing with the `mcp` capability provisions the Site's app and plugin. Update
that app-backed plugin with the authored skills from `projects/studio/apps/plugin/chatgpt/`, retain its
app binding and synchronize the version in both plugin manifests. Site publication
refreshes MCP tools; authored plugin skills are published separately.

### Reconcile the hosted release

Read the existing plugin with Plugin Creator `get_plugin_files` before preparing
an update. Follow every inventory page and retain its `current_release_id`. Read
both manifests, `.app.json` and the skills being replaced, then compare them with
the intended GitHub revision. The hosted version can be ahead of the repository:
publishing may have bumped it without changing the source repository. Choose a
strict semantic version greater than both versions and set it in `plugin.json`
and `.codex-plugin/plugin.json` in the release staging directory. Do not overwrite
newer hosted skill edits without reconciling their content.

Preserve the verified plugin identity, App binding, connection, presentation and
audience. Stage the authored skills and manifests separately from workspace
tooling; `package.json`, `turbo.json` and `scripts/` are not plugin deliverables.
From the release worktree with dependencies installed, validate the staged package:

```sh
npm exec -- agent-plugin validate --platform chatgpt --catalog-skill flux-person-compose-studio --catalog-tool compose_stage_catalog /absolute/path/plugin-stage
```

This uses the shared `@microeinhundert/agent-plugin-cli` to check the manifests and their listing fields, the App binding,
the skill's front matter and its reference graph. Keep the CLI and its dependencies in the release
worktree; do not copy validation tooling into the plugin stage or archive.

### Package without macOS metadata

macOS `tar` can add AppleDouble (`._*`) entries for extended attributes even when
a local archive listing appears clean. Copy the staged plugin with
`agent-plugin stage`, which keeps only `plugin.json`, `.codex-plugin/plugin.json`,
`.app.json` (and `mcp.json`, `.mcp.json` and `assets/`, which the Studio plugin has none of) and the files below `skills/` (never `._*`, `.DS_Store` or `__MACOSX`)
and writes their bytes into a new empty directory, so no extended attributes follow
them. Archive that directory, with the archive outside it:

```sh
npm exec -- agent-plugin stage --platform chatgpt /absolute/path/plugin-stage /absolute/path/plugin-clean
COPYFILE_DISABLE=1 tar -czf /absolute/path/plugin-update.tar.gz -C /absolute/path/plugin-clean .
tar -tzf /absolute/path/plugin-update.tar.gz
```

Inspect the printed inventory: manifests and skills must be rooted at their
original plugin-relative paths, with no workspace tooling or metadata entries.
Upload with `update_plugin`, passing the observed `current_release_id` as
`expected_release_id`. If the release changed, reread and reconcile it before
rebuilding the archive; do not retry an old package with a fresh release ID.

After upload, read back the manifests, App binding and changed skills, and inspect
every inventory page. Verify the published version, content and preserved
connection. Updates overlay the previous release: omitting an unwanted file does
not remove it. If a previous archive introduced metadata files, pass their exact
returned paths in `delete_paths` with a clean update archive, use a higher version
in both manifests, and verify those files are absent after publication.

Install or connect the plugin in ChatGPT. Open the Site's `/connect` page to enter
the BFL API key, which is verified and encrypted per user. Start a new chat and
confirm that Studio tools are available and the composition workflow opens.
