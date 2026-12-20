using UnrealBuildTool;

/// <summary>The runtime module: the stage's actors, the conversion from the original's space and the stage's HLSL folder.</summary>
public class Perihelion : ModuleRules
{
	public Perihelion(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateDependencyModuleNames.AddRange(new string[] { "Engine", "RenderCore" });
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject" });
	}
}
