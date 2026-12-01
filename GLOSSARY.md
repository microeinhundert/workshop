# Studio

Studio composes a person into a scene with FLUX image generation and keeps the user's generations in a private library.

## Language

**Claim**:
A draft's hold by the request submitted from it (`lastJob`): while an individual generation it names stands (running, finished or of uncertain outcome), no other request is paid for from the draft. Until that generation has a record, the claim holds for one minute. A generation group it names holds nothing back, since it lives beside individual generations. Edits of the draft keep the claim.
_Avoid_: Lock, reservation, last job

**Favorite**:
A generation its owner starred to find it again; a deleted generation is never a favorite.
_Avoid_: Bookmark, like, pin, starred item

**Group**:
A set of generations of one draft that share the composition the group saved, shown as one card; it grows as the images of a group request and repeats join it, and each member records how it joined.
_Avoid_: Batch, bulk, set, collection

**Library**:
The user's private page of every image they made, newest first and sectioned by day, optionally narrowed to their favorites; it is one listing of the Site, beside the groups page.
_Avoid_: Gallery, collection, generations page

**Listing**:
A list of generations read page by page, newest first: the library, the favorites, the groups and a draft's history. Each page starts at the newest entry or after a cursor (its start), and the cursor of the next page continues it.
_Avoid_: Gallery, feed, collection

**Reference image**:
One image a generation is composed from: the scene, the person or an additional reference under its key, numbered in generation order and cited in the prompt by its tag (`ref_image_0` for the scene). A generation keeps the references it was submitted with, whatever its draft attaches later.
_Avoid_: Input image, source photo, attachment

**Repeat**:
A new paid generation of a finished generation's saved input under its own request ID; it joins the original's group, or forms a new group with a standalone original.
_Avoid_: Retry, rerun, regenerate, duplicate

**Snapshot**:
A photograph a provider (Wikimedia Commons) holds that the Snapshot Finder found as a candidate scene for a composition, known by its snapshot ID `<provider>:<providerId>` (`commons:128734512`); it is not a Studio image, and the finder stores none of its bytes. Its capture date counts only as its evidence states it, never its upload time, and its location only as its evidence states it: the camera's coordinates (GPS-supported), capture-location metadata (metadata-supported), categories and tags (inferred) or none (unknown), never the uploader's location or the depicted place.
_Avoid_: Stock photo, scene image, search result, picture

**Snapshot collection**:
A named list of snapshots a person keeps together, made, renamed and deleted on `/snapshots/collections` and opened at `/snapshots/collections/:collectionId`. A snapshot may be in several collections; a collection holds the finder's record of each snapshot (its attribution), never its bytes, apart from the favorites, which a collection never changes.

**Stage catalog**:
The ordered list of questionnaire stages a composition asks, with the conditions under which each applies and the shape of its confirmed answer; a draft stores its confirmed answers by stage and derives the stage it asks next from it.
_Avoid_: Workflow, wizard, step list, choices

## Agent harness

Terms of harness-kit (`packages/harness-kit`, published to GitHub Packages as `@microeinhundert/harness-kit`), the guardrails around coding agents (`docs/reference-harness/`, `docs/adr/0008`–`0013`).

**Adapter**:
The layer through which harness-kit reaches one outside tool behind a contract (a forge, a tracker, docs, project resolution), in-process or as an executable speaking the JSON protocol; core names only the contract, never the tool.
_Avoid_: Integration, plugin, connector, driver

**Decision**:
What a Policy answers for one hook call: allow, deny, ask, context or block-stop, with a reason that names the fix. The dispatcher merges the Decisions of every matching Policy into one reply: the first deny wins, block-stop reasons are joined.
_Avoid_: Verdict, result, outcome

**Gate**:
A named check a repository must pass (test, lint, …), resolved from the repository's list, its kind's defaults and derived rules, and run under a time limit and a lock per repository that leaves a one-line finish record.
_Avoid_: Check, step, job

**Package manager**:
The tool that installs a project's Node packages, which harness-kit names for each project (npm, pnpm or bun) from its configuration's `packageManager`, else the nearest `packageManager` field or lockfile; it decides the install command, the program runner and where installed packages lie. Yarn is known only as a manager whose commands a preset refuses.
_Avoid_: Installer, package tool, npm (for every manager)

**Policy**:
One guardrail: the hook events and matchers it applies to, an effect that returns a Decision, a fail mode (open or closed) and a timeout. Config entries and custom code both produce Policies.
_Avoid_: Hook, rule, guard, primitive

**Project**:
What the project catalog (or a project source command) says about a repository, looked up by its name: group, kind, stack, gates, deploy branches and the group's tracker, docs, notify and errors fields. A repository the catalog does not list is not listed, a failure of its own, never a project without fields.
_Avoid_: Repo entry, manifest entry, working copy

**Preset**:
A ready-made config value for a common tool (kubectl, a package manager, a formatter, git conventions) that a user spreads into their config and overrides; data over the built-in Policies, never a code path of its own.
_Avoid_: Profile, template, recipe

**Stack**:
The ecosystem a folder belongs to (`ruby`, `node`, `kustomize` by default), detected by the first configured stack whose marker file the folder holds; a Policy scoped to a stack runs only where the nearest folder up to the repository root holds its marker, and works in that folder.
_Avoid_: Language, toolchain, plugin

**Touch**:
A harness's record that the session changed a branch in a working copy, written by post hooks; stop checks judge only what the session touched, so a session with no Touch is never blocked. Unrelated to a draft's Claim.
_Avoid_: Claim, mark, footprint
