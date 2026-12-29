export { markedFiles } from '#src/shared/api/marked-files.ts';

export { packageRoot, repositoryRoot, workspaceRoot } from '#src/shared/api/repository-root.ts';

export { type ReadOptions, repositoryAt, workspacesAt, workspacesMatching } from '#src/shared/api/repository.ts';

export { workspaceGlobs } from '#src/shared/lib/workspace-globs.ts';

export { carriesMarker } from '#src/shared/model/marker.ts';

export { decodeManifest, DEPENDENCY_FIELDS, type PackageManifest, PackageManifestSchema, type RepositoryField } from '#src/shared/model/package-manifest.ts';

export type { Repository, Workspace } from '#src/shared/model/workspace.ts';

export { ManifestFolderMissing, MarkerNameInvalid, WorkspaceGlobInvalid } from '#src/shared/model/workspaces-failures.ts';
