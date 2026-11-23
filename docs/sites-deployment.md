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

The November 21, 2026 deployment of GitHub revision
`3e0552fafccdd754b0b755c8a4f9d0a0f86f6fe7` built successfully, passed all ten
artifact tests and reached a successful Sites deployment. Browser interactions
and paid BFL generation were not exercised as part of that deployment.

## Generated-image inspection release

The inspection change adds `compose_inspect_image` to the Site MCP server and updates the plugin workflow. It needs no database migration, binding, secret or access-policy changes.

1. Run `npm run check` in the monorepo. The inspection suites exercise generation, stored-image pixels, group members, targeted child-draft revisions, duplicate submission IDs, ownership, deletion and failure responses.
2. Prepare the existing standalone Site checkout with the source and vendoring steps above, then build and run `npm run test:artifact`.
3. Save and publish that exact pushed Site source/archive to the existing project with its existing private audience. Publication refreshes the plugin tool list.
4. Update the existing app-backed plugin with the changed skill and its group/result-handoff references, keeping both manifests on the same newer version and preserving the app binding. Read the published files back.
5. On an existing Ready result, call `compose_result`, then `compose_inspect_image` with the same draft/request IDs. Confirm the response contains a decodable MCP image block and only metadata in JSON/text; no upload or paid job is needed. Repeat for a Ready group member using its individual ID.
6. In ChatGPT, compare actual visible face, hair, clothing and pose with the saved choices. Retain the private Studio page as the delivery link. Corrective paid submissions require user intent or an explicit bounded retry budget. If the host has cached the prior tool list, refresh the connection or start a new chat before testing.

Local tests prove the MCP wire contract and image decoding using the stub provider. Production host visual reasoning requires the connected ChatGPT tools; a successful deployment alone does not prove that behavior.

## Generation-mode release

The stage catalog adds `generationMode` immediately after the two uploads. Its three fixed options and walk-through default are published with the catalog; the saved answer is included in generation snapshots and correction children. No database migration or new binding is required. Publish the Site first, then update the existing plugin skill, choice-UI reference, group-generation reference and synchronized manifest versions.

Check that a new two-image draft asks for the mode, all three selections save/read back, creative answers cannot bypass mode selection, Surprise me can save delegated answers in catalog order, and correction children inherit the submitted mode. Mode selection must not submit paid work by itself. Walk through and verify discloses and authorizes at most five additional paid corrections shared by the whole requested composition/group. The model runs and tracks this loop while its turn is active; the backend does not schedule it or enforce a separate retry quota. Real host testing must verify mode UI and model behavior in addition to the backend contract tests.
