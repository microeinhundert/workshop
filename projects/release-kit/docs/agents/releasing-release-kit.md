# Releasing release-kit

release-kit releases itself through its own workflow: one npm target tagged `release-kit@<version>`, a `prod` lane (under `latest`) and a `next` lane (under `next`) for a prerelease train, both staged for a maintainer's two-factor approval. Its thin workflow passes `setup: npx turbo run build --filter=@microeinhundert/release-kit`, which builds the command line from the workspace before each job.

- **Versions** follow [Releases](../../../../docs/conventions/releases.md), but for release-kit's own 0.1.0, which was set by hand with a hand-written `CHANGELOG.md` entry. The planner releases a manifest's version as it finds it only while no pending changeset bumps its workspace.
- **Credentials.** Until npm has a trusted publisher for the package, publish and deploy stage with the repository secret `NPM_TOKEN`; npm configures a trusted publisher only for a package it already holds, so a first version is always staged with the token. The trusted publisher names `release-kit-release.yml` with no environment and "Allow npm dist-tag" on, since the deploy job moves the lanes' dist-tags.
- Approving and the rest of the operation are in the [`releasing`](../../.agents/skills/releasing/SKILL.md) skill.
