/**
 * Where the stage's Unreal project keeps what the commands read: its folder, its `.uproject`, the manifest the build
 * writes beside the editor modules it built, the folder the Automation tests write their report to, the folder the
 * engine's agent capture writes its frames and frame times to, the folder the Generator saves the content into, the
 * folder `generate --twice` keeps the first run's content in, the folder the build tool writes the compile database of
 * the lint to, the folder the engine's MCP client writes the record of a call to, the folder the editor's runs (a
 * commandlet, the tests) write their logs and result files to, the folder the game's runs (`-game`) write theirs to,
 * the folder of the engine line every engine run of the host takes its turn on, and the folder of the C++ sources,
 * whose steps of the Generator the command line lists.
 */
export interface StageLayout {
  readonly automationReport: string;
  readonly captures: string;
  readonly content: string;
  readonly editorLogs: string;
  readonly editorModules: string;
  readonly engineLine: string;
  readonly firstRunContent: string;
  readonly gameLogs: string;
  readonly lintDatabase: string;
  readonly mcpRecord: string;
  readonly project: string;
  readonly root: string;
  readonly sources: string;
}
