# Greenfield deployment to ChatGPT Sites

Deploy `apps/site/` from a standalone Sites source checkout with its workspace
packages vendored. The GitHub repository and Sites source repository are separate;
a GitHub commit or release alone does not publish the Site.

## Select the Site

Read `apps/site/.openai/hosting.json` and resolve its `project_id` with Sites
`get_site`. The configured Studio URL is
<https://flux-compose-studio.freecoast8.chatgpt.site>.

For a separate installation, register a private Site and save its returned project
ID. Copy identifiers exactly from Sites and Plugin Creator responses. Keep the
hosting project ID, plugin `.app.json` binding, plugin manifests and Site URL
consistent. The Site project ID, app ID and plugin ID are distinct identifiers.

## Prepare the source

1. Use the repository's `.node-version` and npm version allowed by `devEngines`.
   Fetch the intended GitHub revision and record its full SHA.
2. Obtain the Site's source write credential and use the Sites source helper to
   open its repository in a separate checkout. Retain the returned source result
   for packaging. Pass credentials through hidden stdin, never files or command
   arguments.
3. Export `git archive <revision>:apps/site` into the Sites checkout. Retain its
   `.git` and helper state. Do not copy the monorepo's `.git` directory.

   The archive's `.openai/hosting.json` names the configured Studio's project ID.
   When deploying a separate installation, set its `project_id` to the selected
   Site's ID before running any Sites helper; otherwise the build and publication
   target the configured Studio.

4. From the **monorepo root**, install dependencies, validate the source and prepare
   the standalone checkout:

   ```sh
   npm ci
   npm run check
   node packages/sites-checkout/src/cli.ts /absolute/path/to/sites-checkout
   ```

   Preparation copies transitive workspace packages into `vendor/`, rewrites local
   dependencies and creates the standalone lockfile. Keep these prepared files in
   the Sites checkout rather than committing them into `apps/site/`.

5. From the **Sites checkout**, run the Sites `install-dependencies.mjs` helper.
   Installation patches TypeScript and generates the Site's CSS typings; the build
   generates the vendored UI package's typings.

Run Sites helpers from the standalone checkout.

## Configure hosting

Ensure `.openai/hosting.json` declares the D1 binding `DB`, R2 binding `BUCKET`
and `mcp` capability. In Site settings, configure these hosted secrets:

- `CREDENTIAL_ENCRYPTION_KEY`: 32 hexadecimal characters for AES-128 or 64 for
  AES-256. `openssl rand -hex 32` generates a 64-character key.
- `MIGRATION_TOKEN`: the token used by the database initialization command.

Keep secrets out of source files and the hosting manifest.

## Build and publish

Use the Sites source helper to run these commands in order in the prepared checkout:

1. `node <sites-plugin-root>/scripts/build-site.mjs`
2. `npm run test:artifact`

Package after both pass. Pass the helper's returned `project_id`, pushed
`commit_sha` and unchanged archive path to the Sites publication tool. The source
commit belongs to the Sites repository and can differ from the GitHub revision.

For verified owner-only access, use `save_version_and_deploy_private`; otherwise
use the publication action appropriate to the Site's access policy. Poll
`get_deployment_status` until it succeeds or fails, and record the production URL
only after success.

## Initialize the database

Supply `STUDIO_SITE_URL`, `STUDIO_SITES_BYPASS_TOKEN` from `get_site`, and the
hosted `MIGRATION_TOKEN` securely through the process environment. From
`apps/site/` in the monorepo, run:

```sh
npm run db -- migrate --target hosted
npm run db -- status --target hosted
```

The migration command calls `/admin/migrate` and applies pending migrations;
the status command lists applied and pending migrations. User-data routes return
503 until required migrations are applied. See
[the database architecture decision](adr/0001-records-in-d1-with-a-studio-migrator.md).

## Connect the plugin

Publishing with the `mcp` capability provisions the Site's app and plugin. Update
that app-backed plugin with the authored skills from `apps/plugin/`, retain its
app binding and synchronize the version in both plugin manifests. Site publication
refreshes MCP tools; authored plugin skills are published separately.

Install or connect the plugin in ChatGPT. Open the Site's `/connect` page to enter
the BFL API key, which is verified and encrypted per user. Start a new chat and
confirm that Studio tools are available and the composition workflow opens.
