/**
 * Where the stage's Unreal project keeps what the commands read: its folder, its `.uproject`, the manifest
 * the build writes beside the editor modules it built, the folder it writes everything between into (object
 * files, response files), the folder the Automation tests write their report to, the folder the engine's
 * agent capture writes its frames and frame times to, the folder the engine writes its CSV profiles to, the
 * folder the Generator saves the content into, the folder `generate --twice` keeps the first run's content
 * in, the file a run of the Generator lists the files it saved in, the folder the build tool writes the
 * compile database of the lint to, the folder the engine's MCP client writes the record of a call to, the
 * folder the agent-mode runs the commands read (the Generator, the tests, a capture) write their own log and
 * result file to, the folder of the engine line every engine run of the host takes its turn on, the folder of
 * the C++ sources, whose steps of the Generator the command line lists, the folder of the shaders, the folder
 * the engine writes the global shaders it compiled for a check to, the file that remembers for every checkout
 * of the host how long each Automation test took, and the one the parts of a run are dealt their tests by.
 */
export interface ProjectLayout {
  readonly automationReport: string;
  readonly buildFiles: string;
  readonly captures: string;
  readonly content: string;
  readonly cookedShaders: string;
  readonly dealtSeconds: string;
  readonly editorModules: string;
  readonly engineLine: string;
  readonly firstRunContent: string;
  readonly lintDatabase: string;
  readonly mcpRecord: string;
  readonly profiles: string;
  readonly project: string;
  readonly rememberedSeconds: string;
  readonly root: string;
  readonly runFiles: string;
  readonly savedList: string;
  readonly shaders: string;
  readonly sources: string;
}
