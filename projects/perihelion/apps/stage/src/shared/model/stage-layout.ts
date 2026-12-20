/**
 * Where the stage's Unreal project keeps what the commands read: its folder, its `.uproject`, the manifest the build
 * writes beside the editor modules it built, the folder the Automation tests write their report to and the folder the
 * engine's MCP client writes the record of a call to.
 */
export interface StageLayout {
  readonly automationReport: string;
  readonly editorModules: string;
  readonly mcpRecord: string;
  readonly project: string;
  readonly root: string;
}
