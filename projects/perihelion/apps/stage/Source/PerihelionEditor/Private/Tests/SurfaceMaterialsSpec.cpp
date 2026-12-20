#include "Misc/AutomationTest.h"

#include "Engine/Texture2D.h"
#include "MaterialShared.h"
#include "MaterialStatsCommon.h"
#include "Materials/Material.h"
#include "Materials/MaterialInstance.h"
#include "Materials/MaterialInterface.h"
#include "RHIShaderPlatform.h"

#include "Finish.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/MeshAssetWriter.h"
#include "Props/PropsMeshes.h"
#include "StageAssets.h"
#include "Surfaces/SurfaceTextures.h"
#include "Venue/VenueMeshes.h"

#if WITH_DEV_AUTOMATION_TESTS

// The stage's surface, finish and screen materials and the textures they sample, read back from what `npm run unreal:generate` saved under `Content/`: the spec runs after a generate, as every
// look of the stage does.
BEGIN_DEFINE_SPEC(FSurfaceMaterialsSpec, "Perihelion.SurfaceMaterials", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** A material the plan names and the kinds of mesh the stage draws it on. */
struct FExpectedMaterial
{
	FString Name;
	TArray<EMaterialUsage> Usages;
};

/** The usages of a material on the merged and instanced Nanite meshes of the venue (decision 1 and 3): every opaque surface of the stage. */
static TArray<EMaterialUsage> OpaqueUsages()
{
	return {MATUSAGE_Nanite, MATUSAGE_InstancedStaticMeshes};
}

/** Every surface, finish and screen material: the finish master and its sixteen instances, the rigging, the screens, the large surfaces, and the wash curtains, which Nanite cannot draw. */
static TArray<FExpectedMaterial> Expected()
{
	using namespace Perihelion;

	TArray<FExpectedMaterial> Materials;

	for (const TCHAR* const Name : {StageAssets::FinishMaterialParent, StageAssets::RigMaterial, StageAssets::BlackMaterial, StageAssets::DarkMaterial, StageAssets::LedMaterial, StageAssets::RibbonMaterial, StageAssets::EdgeLightMaterial,
			 StageAssets::StripMaterial, StageAssets::SpineLedMaterial, StageAssets::CeilingMaterial, StageAssets::CanopyMaterial, StageAssets::BaffleMaterial, StageAssets::DeckMaterial, StageAssets::RubberMaterial, StageAssets::FloorMaterial,
			 StageAssets::WallMaterial, StageAssets::WorktopMaterial, StageAssets::MetalMaterial, StageAssets::FabricMaterial})
	{
		Materials.Add({Name, OpaqueUsages()});
	}

	for (int32 Finish = 0; Finish < FinishCount; ++Finish)
	{
		Materials.Add({StageAssets::FinishMaterial(static_cast<EFinish>(Finish)), OpaqueUsages()});
	}

	Materials.Add({StageAssets::WashCurtainMaterial, {MATUSAGE_InstancedStaticMeshes}});

	return Materials;
}

/** A texture the surfaces sample, its size in texels and whether it holds a relief (a normal map) rather than masks. */
struct FExpectedTexture
{
	const TCHAR* Name;
	FIntPoint Size;
	bool bIsRelief;
};

/** Every texture the surfaces sample. */
static TArray<FExpectedTexture> ExpectedTextures()
{
	using namespace Perihelion::SurfaceTextures;

	return {
		{Turbulence, {512, 512}, false},
		{Grain, {512, 512}, false},
		{BrushedRelief, {512, 512}, true},
		{DeckPanel, {1024, 512}, false},
		{DeckPanelRelief, {1024, 512}, true},
		{FloorTile, {512, 512}, false},
		{FloorTileRelief, {512, 512}, true},
		{WallPanel, {512, 512}, false},
		{WallPanelRelief, {512, 512}, true},
		{Rubber, {256, 256}, false},
		{RubberRelief, {256, 256}, true},
		{Perforation, {128, 128}, false},
		{PerforationRelief, {128, 128}, true},
		{LedDiode, {64, 64}, false},
		{LedModule, {256, 256}, false},
		{Lens, {512, 512}, false},
		{LensRelief, {512, 512}, true},
	};
}

/** The texture saved under a name; null where the Generator has not written it. */
static UTexture2D* LoadTexture(const TCHAR* Name)
{
	return LoadObject<UTexture2D>(nullptr, *Perihelion::StageAssets::ObjectPath(Perihelion::StageAssets::TexturePath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);
}

/** The material saved under a name, null where the Generator has not written it. */
static UMaterialInterface* Load(const FString& Name)
{
	return LoadObject<UMaterialInterface>(nullptr, *Perihelion::StageAssets::ObjectPath(Perihelion::StageAssets::MaterialPath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);
}

/**
 * The errors of a material's or a static permutation's shaders for Metal SM6, the stage's one shader platform, compiled here and now as the material editor's platform statistics compile them:
 * the tests run without a renderer, so the material holds no resource of its own, and only a statistics resource keeps its shader map off the render thread, which a plain one releases there
 * once too often.
 */
static TArray<FString> MetalErrors(UMaterialInterface& Material)
{
	FMaterialResourceStats* const Resource = new FMaterialResourceStats();
	Resource->SetMaterial(Material.GetMaterial(), Cast<UMaterialInstance>(&Material), SP_METAL_SM6);
	Resource->CacheShaders(EMaterialShaderPrecompileMode::Synchronous);
	Resource->FinishCompilation();

	const TArray<FString> Errors = Resource->GetCompileErrors();

	if (Resource->PrepareDestroy_GameThread())
	{
		TArray<TRefCountPtr<FMaterial>> Released = {TRefCountPtr<FMaterial>(Resource)};
		FMaterial::DeleteMaterialsOnRenderThread(Released);
	}
	else
	{
		delete Resource;
	}

	return Errors;
}

END_DEFINE_SPEC(FSurfaceMaterialsSpec)

void FSurfaceMaterialsSpec::Define()
{
	for (const FExpectedMaterial& Material : Expected())
	{
		Describe(Material.Name, [this, Material]() {
			It(TEXT("exists"), [this, Material]() {
				TestNotNull(Material.Name, Load(Material.Name));
			});

			It(TEXT("is used with every kind of mesh the stage draws it on"), [this, Material]() {
				const UMaterialInterface* const Loaded = Load(Material.Name);

				if (!TestNotNull(Material.Name, Loaded))
				{
					return;
				}

				for (const EMaterialUsage Usage : Material.Usages)
				{
					TestTrue(FString::Printf(TEXT("%s is used with %s"), *Material.Name, *UEnum::GetValueAsString(Usage)), Loaded->GetMaterial_Concurrent()->GetUsageByFlag(Usage));
				}
			});

			It(TEXT("compiles for Metal SM6 without errors"), [this, Material]() {
				UMaterialInterface* const Loaded = Load(Material.Name);

				if (!TestNotNull(Material.Name, Loaded))
				{
					return;
				}

				const TArray<FString> Errors = MetalErrors(*Loaded);
				TestTrue(FString::Printf(TEXT("%s compiles: %s"), *Material.Name, *FString::Join(Errors, TEXT("\n"))), Errors.IsEmpty());
			});
		});
	}

	It(TEXT("adds the wash curtains' light over what is behind them, unlit"), [this]() {
		const UMaterialInterface* const Curtain = Load(Perihelion::StageAssets::WashCurtainMaterial);

		TestTrue(TEXT("The wash curtain is additive and unlit"), Curtain && Curtain->GetBlendMode() == BLEND_Additive && Curtain->GetShadingModels().IsUnlit());
	});

	It(TEXT("lays a clear coat over the coated body and the lens glass alone"), [this]() {
		using namespace Perihelion;

		for (int32 Index = 0; Index < FinishCount; ++Index)
		{
			const EFinish Finish = static_cast<EFinish>(Index);
			const UMaterialInterface* const Loaded = Load(StageAssets::FinishMaterial(Finish));
			const bool bIsCoated = Finish == EFinish::CoatedBody || Finish == EFinish::LensGlass;

			TestTrue(FString::Printf(TEXT("%s is %s"), FinishName(Finish), bIsCoated ? TEXT("clear coated") : TEXT("not clear coated")), Loaded && Loaded->GetShadingModels().HasShadingModel(MSM_ClearCoat) == bIsCoated);
		}
	});

	for (const FExpectedTexture& Texture : ExpectedTextures())
	{
		It(FString::Printf(TEXT("bakes %s at %d by %d texels, linear and wrapping, for the engine to make its mips"), Texture.Name, Texture.Size.X, Texture.Size.Y), [this, Texture]() {
			const UTexture2D* const Loaded = LoadTexture(Texture.Name);

			if (!TestNotNull(Texture.Name, Loaded))
			{
				return;
			}

			// The tests run without a renderer, so the texture's platform data is not built: its source and its settings are what the Generator wrote.
			TestEqual(TEXT("Size"), FIntPoint(Loaded->Source.GetSizeX(), Loaded->Source.GetSizeY()), Texture.Size);
			TestTrue(TEXT("Mips"), Loaded->MipGenSettings != TMGS_NoMipmaps && Loaded->MipGenSettings != TMGS_LeaveExistingMips);
			TestTrue(TEXT("Compressed as a normal map or as masks"), Loaded->CompressionSettings == (Texture.bIsRelief ? TC_Normalmap : TC_Masks));
			TestFalse(TEXT("sRGB"), Loaded->SRGB);
			TestTrue(TEXT("Wraps"), Loaded->AddressX == TA_Wrap && Loaded->AddressY == TA_Wrap);
		});
	}

	It(TEXT("draws every slot of the venue's and the props' meshes with a material the run wrote"), [this]() {
		using namespace Perihelion;

		TArray<FPlanMesh> Meshes = VenueMeshes::Catalogue();
		Meshes.Append(PropsMeshes::Catalogue());

		for (const FPlanMesh& Mesh : Meshes)
		{
			for (const FMeshSlot& Slot : Mesh.Slots)
			{
				TestNotNull(FString::Printf(TEXT("%s's slot %s"), *Mesh.Name, *Slot.Slot.ToString()), Load(Slot.Material));
			}
		}
	});

	It(TEXT("lights a quarter of each diode's pitch, so each diode shines four times the wall's luminance"), [this]() {
		TestNearlyEqual(TEXT("The diode's fill"), Perihelion::SurfaceTextures::LedDiodeFill(), 0.25, 0.03);
	});
}

#endif
