using UnrealBuildTool;

/**
 * The editor module: the Generator, which builds the stage's meshes, materials, textures and map from code.
 */
public class PerihelionEditor : ModuleRules
{
	public PerihelionEditor(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PrivateDependencyModuleNames.AddRange(new string[] { "AnimationCore",           "AssetRegistry",         "Chaos",           "Core",    "CoreUObject", "DynamicMesh",   "Engine",        "GeometryCore", "GeometryFramework", "GeometryScriptingCore",
															 "MaterialEditor",          "MeshConversion",        "MeshDescription", "Niagara", "NiagaraCore", "NiagaraEditor", "NiagaraShader", "Perihelion",   "RenderCore",        "RHI",
															 "SkeletalMeshDescription", "StaticMeshDescription", "UnrealEd" });

		// The effects' lightweight (stateless) Niagara emitters are declared only in Niagara's Internal headers (their
		// modules' shader parameters in NiagaraShader's), which UnrealBuildTool shares with engine modules alone.
		// No public C++ of 5.9 sets such an emitter's modules, and Epic promises nothing for these headers: an engine
		// update may change a module's defaults without a build error, so a capture of the effects follows each one.
		PrivateIncludePaths.Add(System.IO.Path.Combine(EngineDirectory, "Plugins", "FX", "Niagara", "Source", "Niagara", "Internal"));
		PrivateIncludePaths.Add(System.IO.Path.Combine(EngineDirectory, "Plugins", "FX", "Niagara", "Source", "NiagaraShader", "Internal"));
	}
}
