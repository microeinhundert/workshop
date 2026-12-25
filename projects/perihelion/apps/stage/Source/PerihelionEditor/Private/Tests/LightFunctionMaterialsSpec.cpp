#include "Misc/AutomationTest.h"

#include "AssetRegistry/AssetData.h"
#include "AssetRegistry/AssetRegistryModule.h"
#include "AssetRegistry/IAssetRegistry.h"
#include "MaterialShared.h"
#include "MaterialStatsCommon.h"
#include "Materials/Material.h"
#include "Materials/MaterialInstance.h"
#include "Misc/PackageName.h"

#include "Kernel/MaterialAssetWriter.h"
#include "StageAssets.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Every light function the Generator wrote, whichever step wrote it, read back from what `npm run unreal:generate`
 * saved under `Content/`. The engine draws a light's function into its light function atlas only where the material's
 * translator marked it compatible (`HLSLMaterialTranslator.cpp`: no world position, scene depth or scene textures, and
 * no texture coordinates it may have moved, unless the material forces it with
 * `bForceCompatibleWithLightFunctionAtlas`); any other it gives no slot, and the light shines unshaped at its full
 * level with nothing in the log.
 */
BEGIN_DEFINE_SPEC(FLightFunctionMaterialsSpec, "Perihelion.LightFunctionMaterials", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * Every generated material, and every instance with a static permutation of its own, whose domain is a light function.
 */
static TArray<UMaterialInterface*> LightFunctions()
{
	const FString Folder = FPackageName::GetLongPackagePath(Perihelion::StageAssets::MaterialPath(TEXT("M")));
	IAssetRegistry& Registry = FAssetRegistryModule::GetRegistry();
	Registry.ScanPathsSynchronous({Folder}, true);

	TArray<FAssetData> Assets;
	Registry.GetAssetsByPath(FName(Folder), Assets, true);
	TArray<UMaterialInterface*> Found;

	for (const FAssetData& Asset : Assets)
	{
		UMaterialInterface* const Material = Cast<UMaterialInterface>(Asset.GetAsset());
		const UMaterialInstance* const Instance = Cast<UMaterialInstance>(Material);

		if (Material && Material->GetMaterial()->MaterialDomain == MD_LightFunction && (!Instance || Instance->bHasStaticPermutationResource))
		{
			Found.Add(Material);
		}
	}

	return Found;
}

/**
 * Whether a material's shaders, compiled for the stage's platform (`MaterialAssetWriter::ShaderPlatform`), may be drawn
 * into the light function atlas: the flag the translator wrote into their shader map, which is what the atlas reads.
 * None where they do not compile. The compile's resource is released on the render thread, which alone clears its side
 * of the compile.
 */
static TOptional<bool> IsAtlasCompatible(UMaterialInterface& Material)
{
	FMaterialResourceStats* const Resource = new FMaterialResourceStats();
	Resource->SetMaterial(Material.GetMaterial(), Cast<UMaterialInstance>(&Material), Perihelion::MaterialAssetWriter::ShaderPlatform);
	Resource->CacheShaders(EMaterialShaderPrecompileMode::Default);
	Resource->FinishCompilation();

	const TOptional<bool> Compatible = Resource->GetCompileErrors().IsEmpty() ? TOptional<bool>(Resource->MaterialIsLightFunctionAtlasCompatible_GameThread()) : TOptional<bool>();

	Resource->PrepareDestroy_GameThread();
	TArray<TRefCountPtr<FMaterial>> Released = {TRefCountPtr<FMaterial>(Resource)};
	FMaterial::DeleteMaterialsOnRenderThread(Released);

	return Compatible;
}

END_DEFINE_SPEC(FLightFunctionMaterialsSpec)

void FLightFunctionMaterialsSpec::Define()
{
	It(TEXT("draws every generated light function into the engine's light function atlas, so no light shines unshaped"), [this]() {
		const TArray<UMaterialInterface*> Materials = LightFunctions();

		// The heads' projection is one of them, so an empty search is a search that went wrong.
		TestTrue(TEXT("The search finds the generated light functions"), !Materials.IsEmpty());

		for (UMaterialInterface* const Material : Materials)
		{
			const TOptional<bool> Compatible = IsAtlasCompatible(*Material);

			if (TestTrue(FString::Printf(TEXT("%s compiles"), *Material->GetPathName()), Compatible.IsSet()))
			{
				TestTrue(FString::Printf(TEXT("%s is drawn into the atlas (bForceCompatibleWithLightFunctionAtlas where its texture coordinates are its own)"), *Material->GetPathName()), *Compatible);
			}
		}
	});
}

#endif
