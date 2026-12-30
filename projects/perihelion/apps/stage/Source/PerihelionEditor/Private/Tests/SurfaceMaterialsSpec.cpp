#include "Misc/AutomationTest.h"

#include "Engine/Texture2D.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionCustom.h"
#include "Materials/MaterialExpressionFloor.h"
#include "Materials/MaterialExpressionLocalPosition.h"
#include "Materials/MaterialExpressionScalarParameter.h"
#include "Materials/MaterialExpressionTextureCoordinate.h"
#include "Materials/MaterialExpressionTextureSampleParameter2D.h"
#include "Materials/MaterialExpressionWorldPosition.h"
#include "Materials/MaterialInterface.h"

#include "Algo/AnyOf.h"
#include "Finish.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/MeshAssetWriter.h"
#include "Kernel/SurfaceLayout.h"
#include "Props/PropsMeshes.h"
#include "ScreenAtlas.h"
#include "StageAssets.h"
#include "Surfaces/SurfaceTextures.h"
#include "Venue/VenueMeshes.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The stage's surface, finish and screen materials and the textures they sample, read back from what
 * `npm run unreal:generate` saved under `Content/`: the spec runs after a generate, as every look of the stage does.
 */
BEGIN_DEFINE_SPEC(FSurfaceMaterialsSpec, "Perihelion.SurfaceMaterials", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A material the stage draws with, as the asset should be.
 */
struct FExpectedMaterial
{
	/**
	 * Its name, as `StageAssets` has it.
	 */
	FString Name;

	/**
	 * The kinds of mesh the stage draws it on, which the material has to be compiled for.
	 */
	TArray<EMaterialUsage> Usages;
};

/**
 * The usages of a material on merged and instanced Nanite meshes, as every opaque surface of the stage is drawn.
 */
static TArray<EMaterialUsage> OpaqueUsages()
{
	return {MATUSAGE_Nanite, MATUSAGE_InstancedStaticMeshes};
}

/**
 * The light sources drawn as screens, whose meshes are not Nanite.
 */
static TArray<FString> ScreenNames()
{
	using namespace Perihelion;

	return {StageAssets::LedMaterial, StageAssets::EdgeLightMaterial, StageAssets::StripMaterial, StageAssets::SpineLedMaterial, StageAssets::CanopyMaterial, StageAssets::ExitSignMaterial};
}

/**
 * Every surface, finish and screen material: the finish master and an instance
 * per finish, the surfaces of the stage and the hall, and the screens.
 */
static TArray<FExpectedMaterial> Expected()
{
	using namespace Perihelion;

	TArray<FExpectedMaterial> Materials;
	Materials.Add({StageAssets::FinishMaterialParent, OpaqueUsages()});
	Materials.Add({StageAssets::FabricMaterial, OpaqueUsages()});

	// The instances of the surface material, the stage's and the hall's surfaces, laid out in metres.
	const TCHAR* const Surfaces[] = {StageAssets::BaffleMaterial, StageAssets::BlackMaterial, StageAssets::CeilingMaterial, StageAssets::DarkMaterial, StageAssets::DeckMaterial, StageAssets::FloorMaterial, StageAssets::RigMaterial, StageAssets::RubberMaterial,
		StageAssets::WallMaterial, StageAssets::WorktopMaterial, StageAssets::RoofSteelMaterial, StageAssets::ConcreteMaterial, StageAssets::TerraceMaterial, StageAssets::ZincMaterial, StageAssets::LinerMaterial, StageAssets::SeatMaterial,
		StageAssets::DoorMaterial, StageAssets::StepLensMaterial, StageAssets::LampLensMaterial, StageAssets::DoorPaneMaterial, StageAssets::ControlRoomScreenMaterial};

	for (const TCHAR* const Name : Surfaces)
	{
		Materials.Add({Name, OpaqueUsages()});
	}

	for (int32 Finish = 0; Finish < FinishCount; ++Finish)
	{
		Materials.Add({StageAssets::FinishMaterial(static_cast<EFinish>(Finish)), OpaqueUsages()});
	}

	for (const FString& Screen : ScreenNames())
	{
		Materials.Add({Screen, {MATUSAGE_InstancedStaticMeshes}});
	}

	return Materials;
}

/**
 * A texture the surfaces sample, as the asset should be.
 */
struct FExpectedTexture
{
	/**
	 * Its name, as `SurfaceTextures` has it.
	 */
	const TCHAR* Name;

	/**
	 * Its width and height in texels.
	 */
	FIntPoint Size;

	/**
	 * How the engine stores it.
	 */
	TextureCompressionSettings Compression;
};

/**
 * Every texture the surfaces sample: reliefs as normal maps, one mask as a single linear channel, shared masks in BC7.
 */
static TArray<FExpectedTexture> ExpectedTextures()
{
	using namespace Perihelion::SurfaceTextures;

	return {
		{Grain, {512, 512}, TC_BC7},
		{Smudge, {512, 512}, TC_BC7},
		{BrushedRelief, {512, 512}, TC_Normalmap},
		{DeckPanel, {2048, 1024}, TC_BC7},
		{DeckPanelRelief, {2048, 1024}, TC_Normalmap},
		{DeckWear, {1024, 1024}, TC_BC7},
		{FloorTile, {1024, 1024}, TC_BC7},
		{FloorTileRelief, {1024, 1024}, TC_Normalmap},
		{WallPanel, {1024, 1024}, TC_BC7},
		{WallPanelRelief, {1024, 1024}, TC_Normalmap},
		{Formwork, {1024, 1024}, TC_BC7},
		{FormworkRelief, {1024, 1024}, TC_Normalmap},
		{Spangle, {256, 256}, TC_BC7},
		{Rubber, {256, 256}, TC_BC7},
		{RubberRelief, {256, 256}, TC_Normalmap},
		{WeaveRelief, {256, 256}, TC_Normalmap},
		{Perforation, {128, 128}, TC_Grayscale},
		{PerforationRelief, {128, 128}, TC_Normalmap},
		{LedModule, {512, 512}, TC_Grayscale},
	};
}

/**
 * The expressions a material input reads, transitively: every expression upstream of it.
 */
static TSet<UMaterialExpression*> Upstream(const FExpressionInput& Input)
{
	TSet<UMaterialExpression*> Seen;
	TArray<UMaterialExpression*> Open;

	if (Input.Expression)
	{
		Open.Add(Input.Expression);
	}

	while (!Open.IsEmpty())
	{
		UMaterialExpression* const Expression = Open.Pop();
		bool bWasSeen = false;
		Seen.Add(Expression, &bWasSeen);

		if (bWasSeen)
		{
			continue;
		}

		for (FExpressionInputIterator Next{Expression}; Next; ++Next)
		{
			if (Next->Expression)
			{
				Open.Add(Next->Expression);
			}
		}
	}

	return Seen;
}

/**
 * Whether any of the expressions is of a class.
 */
template <typename TExpression> static bool AnyOf(const TSet<UMaterialExpression*>& Expressions)
{
	return Algo::AnyOf(Expressions, [](const UMaterialExpression* const Expression) {
		return Expression->IsA<TExpression>();
	});
}

/**
 * The expression of a material that samples a texture parameter of a name, null where it has none.
 */
static UMaterialExpressionTextureSampleParameter2D* FindSample(const UMaterial& Material, const FName Parameter)
{
	for (UMaterialExpression* const Expression : Material.GetExpressions())
	{
		UMaterialExpressionTextureSampleParameter2D* const Sample = Cast<UMaterialExpressionTextureSampleParameter2D>(Expression);

		if (Sample && Sample->ParameterName == Parameter)
		{
			return Sample;
		}
	}

	return nullptr;
}

/**
 * The custom expression of a material with a description, null where it has none.
 */
static UMaterialExpressionCustom* FindCustom(const UMaterial& Material, const FString& Description)
{
	for (UMaterialExpression* const Expression : Material.GetExpressions())
	{
		UMaterialExpressionCustom* const Custom = Cast<UMaterialExpressionCustom>(Expression);

		if (Custom && Custom->Description == Description)
		{
			return Custom;
		}
	}

	return nullptr;
}

/**
 * The texture saved under a name; null where the Generator has not written it.
 */
static UTexture2D* LoadTexture(const TCHAR* Name)
{
	return LoadObject<UTexture2D>(nullptr, *Perihelion::StageAssets::ObjectPath(Perihelion::StageAssets::TexturePath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);
}

/**
 * The material saved under a name, null where the Generator has not written it.
 */
static UMaterialInterface* Load(const FString& Name)
{
	return LoadObject<UMaterialInterface>(nullptr, *Perihelion::StageAssets::ObjectPath(Perihelion::StageAssets::MaterialPath(Name)), nullptr, LOAD_NoWarn | LOAD_Quiet);
}

/**
 * Why a material's or a static permutation's shaders do not compile for the stage's one shader platform,
 * compiled here and now by the Generator's own compile; none where they do (an instance without a permutation of its
 * own has its parent's). The compile releases its resource on the render thread, always: deleted here once its compile
 * finished, it would still hold the render thread's side of the compile, which only the render thread clears.
 */
static TOptional<FString> CompileError(UMaterialInterface& Material)
{
	const TValueOrError<void, FString> Compiled = Perihelion::MaterialAssetWriter::Compile({&Material});

	return Compiled.HasError() ? TOptional<FString>(Compiled.GetError()) : TOptional<FString>();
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

			It(TEXT("compiles for the stage's shader platform without errors"), [this, Material]() {
				UMaterialInterface* const Loaded = Load(Material.Name);

				if (!TestNotNull(Material.Name, Loaded))
				{
					return;
				}

				const TOptional<FString> Error = CompileError(*Loaded);
				TestFalse(Error.Get(FString::Printf(TEXT("%s compiles"), *Material.Name)), Error.IsSet());
			});
		});
	}

	It(TEXT("lays a clear coat over the lens glass alone, the one finish with a polished coat over what lies beneath"), [this]() {
		using namespace Perihelion;

		for (int32 Index = 0; Index < FinishCount; ++Index)
		{
			const EFinish Finish = static_cast<EFinish>(Index);
			const UMaterialInterface* const Loaded = Load(StageAssets::FinishMaterial(Finish));
			const bool bIsCoated = Finish == EFinish::LensGlass;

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

			// The tests run without a renderer, so the texture's platform data is
			// not built: its source and its settings are what the Generator wrote.
			TestEqual(TEXT("Size"), FIntPoint(static_cast<int32>(Loaded->Source.GetSizeX()), static_cast<int32>(Loaded->Source.GetSizeY())), Texture.Size);
			TestTrue(TEXT("Mips"), Loaded->MipGenSettings != TMGS_NoMipmaps && Loaded->MipGenSettings != TMGS_LeaveExistingMips);
			TestEqual(TEXT("Compression"), Loaded->CompressionSettings.GetValue(), Texture.Compression);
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

	It(TEXT("gives every material a base colour and metal a real material has: a metal reflects half its light or more, a dielectric between charcoal's 2% and fresh snow's 90%"), [this]() {
		for (const FExpectedMaterial& Expected : Expected())
		{
			const UMaterialInterface* const Material = Load(Expected.Name);

			if (!TestNotNull(Expected.Name, Material))
			{
				continue;
			}

			FLinearColor BaseColor;
			float Metallic = 0.0f;
			float Roughness = 0.0f;
			// The surfaces, none of them metal, have no input for it.
			Material->GetScalarParameterValue(FHashedMaterialParameterInfo(TEXT("Metallic")), Metallic);

			if (!TestTrue(FString::Printf(TEXT("%s has a base colour and a roughness"), *Expected.Name),
					Material->GetVectorParameterValue(FHashedMaterialParameterInfo(TEXT("BaseColor")), BaseColor) && Material->GetScalarParameterValue(FHashedMaterialParameterInfo(TEXT("Roughness")), Roughness)))
			{
				continue;
			}

			const float Brightest = FMath::Max3(BaseColor.R, BaseColor.G, BaseColor.B);
			const float Darkest = FMath::Min3(BaseColor.R, BaseColor.G, BaseColor.B);

			TestTrue(FString::Printf(TEXT("%s is a metal or not, never between (%.2f)"), *Expected.Name, Metallic), Metallic == 0.0f || Metallic == 1.0f);
			TestTrue(FString::Printf(TEXT("%s's roughness %.2f is a real surface's"), *Expected.Name, Roughness), Roughness >= 0.02f && Roughness <= 1.0f);

			if (Metallic == 1.0f)
			{
				TestTrue(FString::Printf(TEXT("%s, a metal, reflects %.2f at most and %.2f at least"), *Expected.Name, Brightest, Darkest), Brightest >= 0.5f && Brightest <= 1.0f && Darkest >= 0.04f);
			}
			else
			{
				TestTrue(FString::Printf(TEXT("%s, a dielectric, has an albedo from %.3f to %.3f"), *Expected.Name, Darkest, Brightest), Darkest >= 0.02f && Brightest <= 0.9f);
			}
		}
	});

	It(TEXT("gives the hall's fabric the light back that its paints and its concrete are measured to: a fifth to a quarter from concrete, a tenth from basalt grey, a twentieth from anthracite"), [this]() {
		using namespace Perihelion;

		// A paint card's figure holds the 4% its face mirrors, which the
		// material adds itself: basalt grey's is 14%, anthracite's 8%.
		const TPair<const TCHAR*, FFloatRange> Measured[] = {
			{StageAssets::ConcreteMaterial, FFloatRange(0.2f, 0.26f)},
			{StageAssets::TerraceMaterial, FFloatRange(0.18f, 0.25f)},
			{StageAssets::FloorMaterial, FFloatRange(0.12f, 0.2f)},
			{StageAssets::RoofSteelMaterial, FFloatRange(0.085f, 0.11f)},
			{StageAssets::LinerMaterial, FFloatRange(0.085f, 0.11f)},
			{StageAssets::SeatMaterial, FFloatRange(0.085f, 0.11f)},
			{StageAssets::CeilingMaterial, FFloatRange(0.04f, 0.055f)},
		};

		for (const TPair<const TCHAR*, FFloatRange>& Surface : Measured)
		{
			const UMaterialInterface* const Material = Load(Surface.Key);
			FLinearColor BaseColor;

			if (TestNotNull(Surface.Key, Material) && TestTrue(TEXT("Has a base colour"), Material->GetVectorParameterValue(FHashedMaterialParameterInfo(TEXT("BaseColor")), BaseColor)))
			{
				TestTrue(FString::Printf(TEXT("%s returns %.3f"), Surface.Key, BaseColor.GetLuminance()), Surface.Value.Contains(BaseColor.GetLuminance()));
			}
		}
	});

	It(TEXT("shades what the hall repeats by the bay by each piece's own variety, and runs dirt down its concrete and its sheet"), [this]() {
		using namespace Perihelion;

		for (const TCHAR* const Name : {StageAssets::ConcreteMaterial, StageAssets::TerraceMaterial, StageAssets::SeatMaterial, StageAssets::DoorMaterial, StageAssets::RoofSteelMaterial, StageAssets::LinerMaterial})
		{
			const UMaterialInterface* const Material = Load(Name);

			if (!TestNotNull(Name, Material))
			{
				continue;
			}

			float Tone = 0.0f;
			float Runs = 0.0f;
			Material->GetScalarParameterValue(FHashedMaterialParameterInfo(TEXT("ToneVariety")), Tone);
			Material->GetScalarParameterValue(FHashedMaterialParameterInfo(TEXT("RunAmount")), Runs);
			TestTrue(FString::Printf(TEXT("%s's shade differs by %.2f"), Name, Tone), Tone >= 0.04f && Tone <= 0.2f);
			const bool bIsRainedOn = FStringView(Name) == StageAssets::ConcreteMaterial || FStringView(Name) == StageAssets::LinerMaterial;
			TestTrue(FString::Printf(TEXT("%s's runs, %.2f"), Name, Runs), bIsRainedOn == (Runs >= 0.2f));
		}
	});

	It(TEXT("changes the ground's gloss from place to place, so a lamp's reflection breaks up on the deck and the floor"), [this]() {
		for (const TCHAR* const Name : {Perihelion::StageAssets::DeckMaterial, Perihelion::StageAssets::FloorMaterial})
		{
			const UMaterialInterface* const Material = Load(Name);
			float Change = 0.0f;
			float Dust = 1.0f;

			if (TestNotNull(Name, Material))
			{
				Material->GetScalarParameterValue(FHashedMaterialParameterInfo(TEXT("BroadRoughness")), Change);
				Material->GetScalarParameterValue(FHashedMaterialParameterInfo(TEXT("DustAmount")), Dust);
				TestTrue(FString::Printf(TEXT("%s's roughness changes by %.2f"), Name, Change), Change >= 0.1f);
				TestTrue(FString::Printf(TEXT("%s's dust, %.2f, does not lie over it all"), Name, Dust), Dust <= 0.12f);
			}
		}
	});

	It(TEXT("draws the deck's coating, worn and with its grit, and no joints or bolts of its own, which the platform's mesh models"), [this]() {
		const UMaterialInterface* const Deck = Load(Perihelion::StageAssets::DeckMaterial);

		if (!TestNotNull(TEXT("The deck"), Deck))
		{
			return;
		}

		for (const TTuple<const TCHAR*, bool> Switch : {MakeTuple(TEXT("UsesPattern"), false), MakeTuple(TEXT("UsesRelief"), true), MakeTuple(TEXT("UsesWear"), true)})
		{
			bool bValue = !Switch.Get<1>();
			FGuid Id;
			TestTrue(*FString::Printf(TEXT("%s is a switch of the deck"), Switch.Get<0>()), Deck->GetStaticSwitchParameterValue(FHashedMaterialParameterInfo(Switch.Get<0>()), bValue, Id));
			TestEqual(Switch.Get<0>(), bValue, Switch.Get<1>());
		}
	});

	It(TEXT("binds every LED wall surface, the wall's, the wings', the booth's, the rail's and the battens', to one material with one set of parameters"), [this]() {
		using namespace Perihelion;

		const UMaterialInterface* const Led = Load(StageAssets::LedMaterial);

		if (!TestNotNull(TEXT("The LED material"), Led))
		{
			return;
		}

		TArray<FPlanMesh> Meshes = VenueMeshes::Catalogue();
		const TCHAR* const Surfaces[] = {Perihelion::StageAssets::ScreensMesh, Perihelion::StageAssets::RailScreenMesh, Perihelion::StageAssets::BattenScreenMesh};

		for (const TCHAR* const Surface : Surfaces)
		{
			const FPlanMesh* const Mesh = Meshes.FindByPredicate([Surface](const FPlanMesh& Candidate) {
				return Candidate.Name == Surface;
			});

			// The screens' first slot is the wall's, the wings' and the booth's
			// panels; its others are strips, spine and canopy, other fixture classes.
			if (!TestNotNull(Surface, Mesh) || !TestFalse(*FString::Printf(TEXT("%s has slots"), Surface), Mesh->Slots.IsEmpty()))
			{
				continue;
			}

			const UMaterialInterface* const Bound = Load(Mesh->Slots[0].Material);

			if (!TestNotNull(*FString::Printf(TEXT("%s's LED material"), Surface), Bound))
			{
				continue;
			}

			// The material itself, no instance of it: one set of parameters for every wall.
			TestTrue(*FString::Printf(TEXT("%s draws with the wall's material itself"), Surface), Bound == Led);
		}
	});

	It(TEXT("lays the wall's diodes 22 to a 0.5 m tile on the face's metres, and samples the panel's own picture where each diode sits, at the mip the pixel holds"), [this]() {
		const UMaterialInterface* const Led = Load(Perihelion::StageAssets::LedMaterial);
		const UMaterial* const Material = Led ? Led->GetMaterial() : nullptr;

		if (!TestNotNull(TEXT("The LED material"), Material))
		{
			return;
		}

		float Pitch = 0.0f;
		TestTrue(TEXT("The wall has a diode pitch"), Led->GetScalarParameterValue(FHashedMaterialParameterInfo(TEXT("DiodePitch")), Pitch));
		TestNearlyEqual(TEXT("The diode pitch, metres: 22 diodes a 0.5 m tile, so every tile edge falls between two diodes"), static_cast<double>(Pitch), 0.5 / 22.0, 1.0e-5);

		const UMaterialExpressionCustom* const Diodes = FindCustom(*Material, TEXT("Diodes"));
		const UMaterialExpressionTextureSampleParameter2D* const Content = FindSample(*Material, TEXT("Screens"));

		if (!TestNotNull(TEXT("The diodes"), Diodes) || !TestNotNull(TEXT("The content"), Content))
		{
			return;
		}

		TestEqual(TEXT("What the content is read from"), GetNameSafe(Content->Texture), FString(Perihelion::ScreenAtlas::Texture));

		const FCustomInput* const Cell = Diodes->Inputs.FindByPredicate([](const FCustomInput& Input) {
			return Input.InputName == TEXT("Cell");
		});

		if (!TestNotNull(TEXT("The diodes' cell"), Cell))
		{
			return;
		}

		const TSet<UMaterialExpression*> CellInputs = Upstream(Cell->Input);
		// The meshes lay an LED face out in metres from its top left
		// corner, so the tiles and diodes start at the face's edges.
		TestTrue(TEXT("The diodes are laid on the face's metres"), AnyOf<UMaterialExpressionTextureCoordinate>(CellInputs));
		TestFalse(TEXT("The diodes are not laid on the mesh's origin"), AnyOf<UMaterialExpressionLocalPosition>(CellInputs));
		TestFalse(TEXT("The diodes are not laid on the world"), AnyOf<UMaterialExpressionWorldPosition>(CellInputs));

		/**
		 * Whether any of the expressions is a layer of the mesh's texture coordinates.
		 */
		const auto ReadsCoordinates = [](const TSet<UMaterialExpression*>& Expressions, const int32 Layer) {
			return Algo::AnyOf(Expressions, [Layer](const UMaterialExpression* const Expression) {
				const UMaterialExpressionTextureCoordinate* const Coordinate = Cast<UMaterialExpressionTextureCoordinate>(Expression);

				return Coordinate && Coordinate->CoordinateIndex == Layer;
			});
		};

		/**
		 * Whether any of them is a float of the piece's own data.
		 */
		const auto ReadsData = [](const TSet<UMaterialExpression*>& Expressions, const int32 Index) {
			return Algo::AnyOf(Expressions, [Index](const UMaterialExpression* const Expression) {
				const UMaterialExpressionScalarParameter* const Parameter = Cast<UMaterialExpressionScalarParameter>(Expression);

				return Parameter && Parameter->bUseCustomPrimitiveData && Parameter->PrimitiveDataIndex == Index;
			});
		};

		// A panel's picture is its own rectangle of the texture, by the
		// coordinates its mesh holds for it and the offset of its carrier.
		const TSet<UMaterialExpression*> Place = Upstream(Content->Coordinates);
		TestTrue(TEXT("The picture is read in the panel's own rectangle"), ReadsCoordinates(Place, Perihelion::SurfaceLayout::AtlasLayer));
		TestTrue(TEXT("moved by its carrier's offset"), ReadsData(Place, Perihelion::ScreenAtlas::CarrierOffsetData) && ReadsData(Place, Perihelion::ScreenAtlas::CarrierOffsetData + 1));
		TestTrue(TEXT("to the middle of the diode"), AnyOf<UMaterialExpressionFloor>(Place));

		// The diode's middle steps from one to the next, and a mip picked by it would jump to the finest at each step.
		TestEqual(TEXT("How the mip is picked"), Content->MipValueMode.GetValue(), TMVM_Derivative);

		for (const FExpressionInput* const Derivative : {&Content->CoordinatesDX, &Content->CoordinatesDY})
		{
			const TSet<UMaterialExpression*> Change = Upstream(*Derivative);
			TestTrue(TEXT("The mip follows the panel's coordinates"), ReadsCoordinates(Change, Perihelion::SurfaceLayout::AtlasLayer));
			TestFalse(TEXT("and not the diode's middle"), AnyOf<UMaterialExpressionFloor>(Change));
		}
	});
}

#endif
