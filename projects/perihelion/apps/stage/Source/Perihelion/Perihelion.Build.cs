using System.IO;
using UnrealBuildTool;

/**
 * The runtime module: the stage actor and its parts, the show's score and views,
 * the conversion from the stage plan's frame and the stage's HLSL folder.
 */
public class Perihelion : ModuleRules
{
	public Perihelion(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateDependencyModuleNames.AddRange(new string[] { "AudioMixer", "AudioPlatformConfiguration", "CinematicCamera", "HTTP", "HTTPServer", "InputCore", "Json", "JsonUtilities", "Niagara", "RemoteControlCommon", "RenderCore", "Renderer", "RHI",
															 "Serialization", "Slate", "SlateCore", "WebRemoteControl" });
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine" });
		// What a decoder of the engine tells of a sound (`FSoundQualityInfo`), which the engine's own runtime reads
		// from this header of its tools too (`SoundClip.cpp`). Its declarations alone; nothing of the module is linked.
		PrivateIncludePathModuleNames.Add("TargetPlatform");
		// The layout the shaders and the C++ share (`LightReachLayout.ush`).
		PublicIncludePaths.Add(Path.Combine(ModuleDirectory, "..", "..", "Shaders"));

		// Set the name on the LED wall (`LetterOutlines.cpp`): the one its letters,
		// the other their outlines, which the engine's build of HarfBuzz leaves out.
		AddEngineThirdPartyPrivateStaticDependencies(Target, "HarfBuzz");
		AddEngineThirdPartyPrivateStaticDependencies(Target, "FreeType2");
		// Unicode's own word on the name's characters, which the engine
		// asks for itself and passes on to no module (`WrittenText.cpp`).
		AddEngineThirdPartyPrivateStaticDependencies(Target, "ICU");

		// The licence of the typeface that a packaged stage carries (`Typefaces.h`), which has to lie beside it.
		RuntimeDependencies.Add("$(ProjectDir)/Content/Licenses/roboto-flex-ofl.txt", Path.Combine(ModuleDirectory, "..", "..", "..", "..", "packages", "typeface", "src", "app", "typeface-licenses", "roboto-flex-ofl.txt"), StagedFileType.NonUFS);

		// The Score of the opening, which the stage reads as it starts to play it (`OpeningClips.cpp`).
		RuntimeDependencies.Add("$(ProjectDir)/Scores/opening.score.json", StagedFileType.NonUFS);

		// Sentry's plugin is fetched by `npm run unreal:sentry` and lies in no checkout
		// by itself, so the module is built without it too, and then reports nothing.
		string SentryPlugin = Path.Combine(ModuleDirectory, "..", "..", "Plugins", "Sentry", "Sentry.uplugin");
		bool bHasSentry = File.Exists(SentryPlugin);
		PrivateDefinitions.Add($"WITH_PERIHELION_SENTRY={(bHasSentry ? 1 : 0)}");
		ExternalDependencies.Add(SentryPlugin);

		if (bHasSentry)
		{
			PrivateDependencyModuleNames.Add("Sentry");
		}

		if (Target.Platform == UnrealTargetPlatform.Mac)
		{
			// Says how long the Mac's output takes to be heard, which the engine does not ask (`OutputLatency.cpp`).
			PublicFrameworks.Add("CoreAudio");
		}

		if (Target.bBuildEditor)
		{
			// The audio device without hardware, whose samples the checks of the sound read.
			PrivateDependencyModuleNames.Add("NonRealtimeAudioRenderer");
			// The meshes' collision, which the check of the lights' reaches asks (`FLightStops`).
			PrivateDependencyModuleNames.Add("Chaos");
		}
	}
}
