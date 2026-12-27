using System.IO;
using UnrealBuildTool;

/**
 * The runtime module: the stage actor and its parts, the show's score and views, the conversion from the stage plan's
 * frame and the stage's HLSL folder.
 */
public class Perihelion : ModuleRules
{
	public Perihelion(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateDependencyModuleNames.AddRange(new string[] { "CinematicCamera", "HTTPServer", "InputCore", "Json", "JsonUtilities", "Niagara", "RemoteControlCommon", "RenderCore", "Renderer", "RHI", "Serialization", "Slate", "SlateCore", "WebRemoteControl" });
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine" });
		// The layout the shaders and the C++ share (`LightReachLayout.ush`).
		PublicIncludePaths.Add(Path.Combine(ModuleDirectory, "..", "..", "Shaders"));

		if (Target.bBuildEditor)
		{
			// The meshes' collision, which the check of the lights' reaches asks (`FLightStops`).
			PrivateDependencyModuleNames.Add("Chaos");
		}
	}
}
