using UnrealBuildTool;

/// <summary>The editor module: the Generator, which builds the stage's meshes, materials and map from code.</summary>
public class PerihelionEditor : ModuleRules
{
	public PerihelionEditor(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateDependencyModuleNames.AddRange(new string[] { "AssetRegistry", "Core", "CoreUObject", "Engine", "MaterialEditor", "MeshDescription", "Perihelion", "StaticMeshDescription", "UnrealEd" });
	}
}
