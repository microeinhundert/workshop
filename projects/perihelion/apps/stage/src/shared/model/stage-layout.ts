/**
 * Where the stage's Unreal project keeps what the commands read: its folder, its `.uproject`, the manifest the build
 * writes beside the editor modules it built, the folder the Automation tests write their report to, the folder the
 * engine's agent capture writes its frames and frame times to, the folder the Generator saves the content into, the
 * folder the build tool writes the compile database of the lint to, the folder the engine's MCP client writes the
 * record of a call to and the folder the editor's runs write their logs and result files to.
 */
export interface StageLayout {
  readonly automationReport: string;
  readonly captures: string;
  readonly content: string;
  readonly editorLogs: string;
  readonly editorModules: string;
  readonly lintDatabase: string;
  readonly mcpRecord: string;
  readonly project: string;
  readonly root: string;
}
