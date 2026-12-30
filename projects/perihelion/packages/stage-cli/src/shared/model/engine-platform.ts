/**
 * What the engine and its programs differ in between the systems the stage is built and run on: every other module
 * reads it here, so that no command asks for the system itself.
 */
export interface EnginePlatform {
  /**
   * The switches a build takes on this system beside those of every build.
   */
  readonly buildSwitches: readonly string[];
  /**
   * The editor's program, below the engine's folder of this system's programs.
   */
  readonly editor: string;
  /**
   * Where the engine runs of every checkout of the host take their turn, below the home folder:
   * among the caches, since a line left there by a reset host holds nothing a later run needs.
   */
  readonly engineLine: string;
  /**
   * The engine's own name for the system: of its folders of programs, and of the platform a build and a cook are for.
   */
  readonly name: 'Linux' | 'Mac';
  /**
   * The engine's name for the one shader format the stage renders in here, as `Config/DefaultEngine.ini` targets it.
   */
  readonly shaderFormat: string;
  /**
   * What a message calls the system.
   */
  readonly title: string;
}

/**
 * A Mac, which renders with Metal.
 */
export const MAC: EnginePlatform = {
  buildSwitches: [],
  editor: 'UnrealEditor.app/Contents/MacOS/UnrealEditor',
  engineLine: 'Library/Caches/Perihelion/EngineLine-3',
  name: 'Mac',
  shaderFormat: 'METAL_SM6',
  title: 'the Mac',
};

/**
 * A Linux machine, which renders with Vulkan.
 */
export const LINUX: EnginePlatform = {
  // The build accelerator runs each action in a sandbox of its own, in which a link fails ("cannot open rm") where the
  // first `rm` on the path is a script, as it is in the shell of an agent; it runs the same actions without it.
  buildSwitches: ['-NoUBA'],
  editor: 'UnrealEditor',
  engineLine: '.cache/Perihelion/EngineLine-3',
  name: 'Linux',
  shaderFormat: 'VULKAN_SM6',
  title: 'Linux',
};
