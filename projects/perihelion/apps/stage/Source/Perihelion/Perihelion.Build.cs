using UnrealBuildTool;

/// <summary>The runtime module: the stage actor and its parts, the show's score and views, the conversion from the stage plan's frame and the stage's HLSL folder.</summary>
public class Perihelion : ModuleRules
{
	public Perihelion(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateDependencyModuleNames.AddRange(new string[] { "CinematicCamera", "HTTPServer", "Json", "JsonUtilities", "Niagara", "RemoteControlCommon", "RenderCore", "Renderer", "RHI", "WebRemoteControl" });
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine" });
	}
}
