/**
 * Where the stage's Unreal project keeps what the commands read: its folder, its `.uproject` and the manifest the build
 * writes beside the editor modules it built.
 */
export interface StageLayout {
  readonly editorModules: string;
  readonly project: string;
  readonly root: string;
}
