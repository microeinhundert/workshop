# Dashboard

The Dashboard is the private page of the person who owns this repository. It shows what waits for them, what their agent sessions do and what was decided without them. The sessions write documents, and the page shows them as they change.

The page is an artifact of Claude, so only a Claude session that is signed in as the owner can upload it. This repository is public: it holds the page, but never its address or what is stored for it. Every example here is invented.

## Workspaces

- [`apps/page/`](apps/page/README.md): `@microeinhundert/owner-dashboard-page`, the page. It is private.
- [`packages/cli/`](packages/cli/README.md): `@microeinhundert/owner-dashboard-cli`, the command line `dashboard`, which checks what a session stores, holds the page against GitHub and prepares an upload. It is private.
- [`packages/documents/`](packages/documents/README.md): `@microeinhundert/owner-dashboard-documents`, the fields of the stored documents. It is private.
