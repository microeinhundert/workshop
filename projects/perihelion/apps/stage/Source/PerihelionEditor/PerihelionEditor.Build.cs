using UnrealBuildTool;

/// <summary>The editor module: the Generator, which builds the stage's meshes, materials, textures and map from code.</summary>
public class PerihelionEditor : ModuleRules
{
	public PerihelionEditor(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateDependencyModuleNames.AddRange(new string[] { "AnimationCore", "AssetRegistry", "Core", "CoreUObject", "DynamicMesh", "Engine", "GeometryCore", "GeometryFramework", "GeometryScriptingCore", "MaterialEditor", "MeshConversion", "MeshDescription",
															 "Perihelion", "RenderCore", "RHI", "StaticMeshDescription", "UnrealEd" });
	}
}
