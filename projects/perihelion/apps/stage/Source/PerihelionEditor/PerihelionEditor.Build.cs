using UnrealBuildTool;

/// <summary>The editor module: the Generator, which builds the stage's meshes, materials and map from code.</summary>
public class PerihelionEditor : ModuleRules
{
	public PerihelionEditor(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine" });
	}
}
