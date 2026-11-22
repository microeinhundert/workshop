# Deploying the Studio to ChatGPT Sites

The Studio's GitHub repository and its Sites source repository are separate.
Publish from a prepared standalone checkout of `apps/site/`, with its workspace
packages vendored. A GitHub commit or release alone does not update the Site.

## Confirm the destination

Read `apps/site/.openai/hosting.json` and resolve its `project_id` with Sites
`get_site`. The current production URL is
<https://flux-compose-studio.freecoast8.chatgpt.site>.

If Sites returns `project_not_found`, check the selected account/workspace. If
necessary, discover the existing Site and call `get_site` with
`include_mcp_connection: true`; verify that its returned plugin ID matches the
intended plugin. During the November 21, 2026 deployment, the repository still
pointed to an older Site even though the current Site was available to its owner.
Do not create another Site or guess a replacement ID to recover an update.
Copy identifiers exactly from Sites and Plugin Creator responses.

Keep the hosting project ID, the plugin's `.app.json` binding, both plugin
manifests and the documented URL consistent. The plugin's app ID and plugin name
come from Plugin Creator; the Site project ID comes from Sites. They are distinct
identifiers. Sync the published plugin version when reconciling its manifests.
Updating the Site refreshes its MCP tools; updating authored plugin skills is a
separate release.

## Prepare the source

1. Fetch the intended GitHub revision and record its full SHA.
2. Use the Sites source helper with the existing project's write credential to
   open its source repository in a separate checkout. Keep the returned source
   result for packaging. Pass credentials through the helper's hidden stdin;
   never save them to a file or place them in a command argument.
3. Replace the checkout's application files with `git archive <revision>:apps/site`
   from GitHub. Remove obsolete application files from the previous version, but
   preserve the checkout's `.git`, Sites helper state and existing hosting manifest.
   Retain the destination's project ID and storage/capability declarations when
   reconciling the incoming manifest. Do not copy the monorepo's `.git` directory.
4. From the **monorepo root**, run:

   ```sh
   npm ci
   node packages/sites-checkout/src/cli.ts /absolute/path/to/sites-checkout
   ```

   This copies the transitive workspace packages into `vendor/`, rewrites their
   local dependencies and creates the standalone lockfile. It resolves transitive
   dependencies; inspect failures before proceeding. Do not commit the prepared
   package manifest, lockfile or `vendor/` directory back into `apps/site/`.

5. From the **Sites checkout**, run the Sites `install-dependencies.mjs` helper.
   The install's prepare hook patches TypeScript and generates the Site's CSS
   typings. The build also generates typings for the vendored UI package.

Use the repository's `.node-version` and npm version allowed by `devEngines`.
Run Sites helpers from the standalone checkout: running the identity helper from
the monorepo root can create an unrelated root `.openai/hosting.json`. An identity
helper rejection that the manifest belongs to another Site requires reconciling
the verified destination, rather than generating another project.

In a network-restricted Codex session, `Could not resolve host` for GitHub, the
Sites Git endpoint or npm can be a sandbox network restriction. Use the normal
network approval path for the same operation. This does not require changing the
application, its dependency versions or its hosting configuration.

## Validate and publish

Use the Sites source helper to run these ordered commands in the prepared checkout:

1. `node <sites-plugin-root>/scripts/build-site.mjs`
2. `npm run test:artifact`

The first runs the project's `vp build`; the second checks the built Worker,
including production manifest/runtime behavior. Package only after these pass.
For changes to application code, also run the checks appropriate to that change.

Pass the source helper's returned `project_id`, pushed `commit_sha` and unchanged
archive path directly to the Sites publication tool. The pushed source commit is
in the Sites repository and can differ from the original GitHub SHA. Preserve the
existing audience, storage bindings (`DB`, `BUCKET`) and runtime secrets; do not
replace an existing `CREDENTIAL_ENCRYPTION_KEY` or `MIGRATION_TOKEN` during an
update. A Site without `MIGRATION_TOKEN` cannot be migrated: set it once as a
hosted secret before the first deployment that needs a migration.

For verified owner-only access, use `save_version_and_deploy_private`; otherwise
use the publication operation appropriate to the returned access policy. Poll
`get_deployment_status` while pending, building or publishing, and report success
only after a terminal successful result with the production URL. Open the result
in Codex when available. A queued browser handoff is not a browser verification.

## Migrate the database

A deployment whose code expects a schema migration answers 503 for user data
(pages, RPCs and MCP tools) until the migration is applied. Right after a
successful deployment, run from `apps/site/` of the monorepo:

```sh
STUDIO_SITE_URL=https://flux-compose-studio.freecoast8.chatgpt.site \
STUDIO_SITES_BYPASS_TOKEN=<OAI-Sites-Authorization token from get_site> \
MIGRATION_TOKEN=<the hosted MIGRATION_TOKEN> \
npm run db -- migrate --target hosted
```

The command posts once to `/admin/migrate`, which applies every pending
migration within that request and prints the applied and pending migrations;
re-running it changes nothing. `npm run db -- status --target hosted` lists them
without applying. The CLI sends the bypass token as `OAI-Sites-Authorization:
Bearer <token>`; the variable holds the token from `get_site`, with or without
the `Bearer ` prefix. Pass the tokens through the environment only; never write them
to a file or a command that is logged. See
`docs/adr/0001-records-in-d1-with-a-studio-migrator.md`.

## Copy the R2 records once (removed by #71)

The first deployment on D1 starts with an empty database, while the records
written before it are JSON objects in R2. Copy them once, in this order:

1. **Deploy** the Site as above.
2. **Migrate**: `npm run db -- migrate --target hosted` (applies `0004-r2-copy-progress`
   among the others).
3. **Copy**, from `apps/site/` with the same environment as `migrate`:

   ```sh
   npm run db -- copy-r2 --target hosted
   ```

   The command posts to `/admin/copy-r2` until the Site reports the copy done.
   Each request copies one bounded page of every user's R2 records and persists
   its cursor and totals in D1, so an interrupted run resumes when the command
   runs again, and a run after the copy finished changes nothing. R2 is only read,
   and a record D1 already holds is never replaced. It prints the records copied
   per type (`credentials`, `drafts`, `generations`, `groups`,
   `previewDimensions`) and every unconvertible record with its R2 key and reason.

4. **Verify**: compare the printed counts with the R2 objects under
   `users/*/drafts/`, `users/*/jobs/`, `users/*/credential` and
   `users/*/previews/*/*/*/info`, review every unconvertible record, and open the
   gallery, a detail page and a group page as the owner.

5. **Delete the R2 JSON records**, only after the owner has verified the copy, and
   from `apps/site/` with the same environment:

   ```sh
   npm run db -- delete-r2-records --target hosted
   ```

   This dry run lists every key with the exact shape of a copied record
   (`users/*/credential`, `users/*/drafts/*`, `users/*/jobs/*/*` and
   `users/*/previews/*/*/*/info`), prints the counts per kind, the total and a
   sample of keys, and deletes nothing; image bytes are never listed. Report the
   counts to the owner and delete only after their explicit approval of them:

   ```sh
   npm run db -- delete-r2-records --target hosted --delete --expected-total <approved total>
   ```

   The delete repeats the dry run and refuses unless its total equals the approved
   one, then prints the records deleted per kind and how many remain, and fails
   unless it deleted exactly the approved total and none remain.

Issue #71 removes these steps and their code once the R2 JSON records are deleted.

The November 21, 2026 deployment of GitHub revision
`3e0552fafccdd754b0b755c8a4f9d0a0f86f6fe7` built successfully, passed all ten
artifact tests and reached a successful Sites deployment. Browser interactions
and paid BFL generation were not exercised as part of that deployment.
