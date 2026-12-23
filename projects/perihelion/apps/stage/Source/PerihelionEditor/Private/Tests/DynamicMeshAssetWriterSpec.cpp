#include "Misc/AutomationTest.h"

#include "AssetCompilingManager.h"
#include "DynamicMesh/DynamicMesh3.h"
#include "Engine/StaticMesh.h"
#include "GeometryScript/MeshBooleanFunctions.h"
#include "GeometryScript/MeshModelingFunctions.h"
#include "GeometryScript/MeshPrimitiveFunctions.h"
#include "StaticMeshAttributes.h"
#include "StaticMeshResources.h"
#include "UDynamicMesh.h"

#include "Finish.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/MeshAssetWriter.h"
#include "Kernel/TransientDynamicMesh.h"
#include "StageSpace.h"
#include "Tests/NameLists.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * A mesh modelled with Geometry Script written as a static mesh: its slots, its size, its fallback and what fails it.
 */
BEGIN_DEFINE_SPEC(FDynamicMeshAssetWriterSpec, "Perihelion.DynamicMeshAssetWriter", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The asset the Specs write, which no step of the Generator writes.
 */
static constexpr const TCHAR* SpecMesh = TEXT("SM_DynamicMeshAssetWriterSpec");

/**
 * Models a loudspeaker cabinet such as the stage's: a box 0.6 m across, 0.9 m high and 0.5 m deep with its edges
 * rounded by 2 cm, in the coated body finish, and on its front, toward the audience, a perforated grille 0.5 by 0.7 m
 * and 1 cm proud, 0.1 m above the floor.
 */
void ModelCabinet(const Perihelion::FTransientDynamicMesh& Mesh) const
{
	using Perihelion::StageSpace::Position;
	using Perihelion::StageSpace::Size;

	const FVector Body = Size(FVector(0.6, 0.9, 0.5));
	const FVector Grille = Size(FVector(0.5, 0.7, 0.01));

	FGeometryScriptPrimitiveOptions BodyOptions;
	BodyOptions.MaterialID = Perihelion::FinishMaterialId(Perihelion::EFinish::CoatedBody);
	BodyOptions.PolygroupMode = EGeometryScriptPrimitivePolygroupMode::PerFace;
	UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendBox(Mesh.Get(), BodyOptions, FTransform::Identity, static_cast<float>(Body.X), static_cast<float>(Body.Y), static_cast<float>(Body.Z), 0, 0, 0, EGeometryScriptPrimitiveOriginMode::Base, Mesh.Debug());

	FGeometryScriptMeshBevelOptions Rounding;
	Rounding.BevelDistance = static_cast<float>(0.02 * Perihelion::StageSpace::CentimetresPerMetre);
	Rounding.bInferMaterialID = true;
	Rounding.SetMaterialID = Perihelion::FinishMaterialId(Perihelion::EFinish::CoatedBody);
	Rounding.Subdivisions = 3;
	UGeometryScriptLibrary_MeshModelingFunctions::ApplyMeshPolygroupBevel(Mesh.Get(), Rounding, Mesh.Debug());

	FGeometryScriptPrimitiveOptions GrilleOptions;
	GrilleOptions.MaterialID = Perihelion::FinishMaterialId(Perihelion::EFinish::PerforatedGrille);
	const FTransform GrillePlace(Position(FVector(0.0, 0.1, 0.255)));
	UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendBox(Mesh.Get(), GrilleOptions, GrillePlace, static_cast<float>(Grille.X), static_cast<float>(Grille.Y), static_cast<float>(Grille.Z), 0, 0, 0, EGeometryScriptPrimitiveOriginMode::Base, Mesh.Debug());
}

/**
 * The triangles of a transient mesh.
 */
static int32 TriangleCount(const Perihelion::FTransientDynamicMesh& Mesh)
{
	int32 Count = 0;
	Mesh.Get()->ProcessMesh([&Count](const UE::Geometry::FDynamicMesh3& Read) {
		Count = Read.TriangleCount();
	});

	return Count;
}

/**
 * A transient mesh's description, with the finishes' slots.
 */
static TValueOrError<FMeshDescription, FString> DescriptionOf(const Perihelion::FTransientDynamicMesh& Mesh)
{
	TOptional<TValueOrError<FMeshDescription, FString>> Description;
	Mesh.Get()->ProcessMesh([&Description](const UE::Geometry::FDynamicMesh3& Read) {
		Description.Emplace(Perihelion::DynamicMeshAssetWriter::ToMeshDescription(Read, Perihelion::MeshAssetWriter::FinishSlots()));
	});

	return MoveTemp(*Description);
}

/**
 * The finishes' slots, each naming a material no run writes.
 */
static TArray<Perihelion::FMeshSlot> UnwrittenFinishSlots()
{
	TArray<Perihelion::FMeshSlot> Slots = Perihelion::MeshAssetWriter::FinishSlots();

	for (Perihelion::FMeshSlot& Slot : Slots)
	{
		Slot.Material = TEXT("MI_DynamicMeshAssetWriterSpecUnwritten");
	}

	return Slots;
}

/**
 * The names of a static mesh's material slots, in their order.
 */
static TArray<FName> SlotNames(const UStaticMesh& Mesh)
{
	TArray<FName> Names;

	for (const FStaticMaterial& Material : Mesh.GetStaticMaterials())
	{
		Names.Add(Material.MaterialSlotName);
	}

	return Names;
}

END_DEFINE_SPEC(FDynamicMeshAssetWriterSpec)

void FDynamicMeshAssetWriterSpec::Define()
{
	using Perihelion::DynamicMeshAssetWriter::ToMeshDescription;
	using Perihelion::DynamicMeshAssetWriter::WriteStaticMesh;

	Describe(TEXT("ToMeshDescription"), [this]() {
		It(TEXT("gives one polygon group per finish the mesh uses, in the order of the finishes, named after its slot"), [this]() {
			const Perihelion::FTransientDynamicMesh Cabinet;
			ModelCabinet(Cabinet);

			const TValueOrError<FMeshDescription, FString> Description = DescriptionOf(Cabinet);

			if (!TestFalse(TEXT("Fails"), Description.HasError()))
			{
				AddError(Description.GetError());
				return;
			}

			const TPolygonGroupAttributesConstRef<FName> Names = FStaticMeshConstAttributes(Description.GetValue()).GetPolygonGroupMaterialSlotNames();
			TArray<FName> Groups;

			for (const FPolygonGroupID Group : Description.GetValue().PolygonGroups().GetElementIDs())
			{
				Groups.Add(Names[Group]);
			}

			Perihelion::NameLists::TestSameNames(*this, TEXT("Polygon groups"), Groups, TArray<FName>{TEXT("MI_Finish_CoatedBody"), TEXT("MI_Finish_PerforatedGrille")});
			TestEqual(TEXT("Triangles"), Description.GetValue().Triangles().Num(), TriangleCount(Cabinet));
		});

		It(TEXT("fails, naming the id, for a triangle whose material id has no slot"), [this]() {
			const Perihelion::FTransientDynamicMesh Mesh;
			FGeometryScriptPrimitiveOptions Options;
			Options.MaterialID = Perihelion::FinishCount;
			UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendBox(Mesh.Get(), Options, FTransform::Identity, 100.0f, 100.0f, 100.0f, 0, 0, 0, EGeometryScriptPrimitiveOriginMode::Base, Mesh.Debug());

			const TValueOrError<FMeshDescription, FString> Description = DescriptionOf(Mesh);

			TestTrue(TEXT("Fails"), Description.HasError());
			TestTrue(TEXT("Names the id"), Description.HasError() && Description.GetError().Contains(FString::Printf(TEXT("material id %d"), Perihelion::FinishCount)));
		});

		It(TEXT("fails for a mesh without triangles"), [this]() {
			const UE::Geometry::FDynamicMesh3 Empty;

			TestTrue(TEXT("Fails"), ToMeshDescription(Empty, Perihelion::MeshAssetWriter::FinishSlots()).HasError());
		});
	});

	Describe(TEXT("WriteStaticMesh"), [this]() {
		It(TEXT("writes a rounded box of design dimensions as a Nanite mesh with a slot per finish, named as its instance, every triangle and its size in centimetres"), [this]() {
			const Perihelion::FTransientDynamicMesh Cabinet;
			ModelCabinet(Cabinet);
			Perihelion::FGeneratorContext Context;

			const TValueOrError<UStaticMesh*, FString> Written = WriteStaticMesh(Context, SpecMesh, Cabinet, Perihelion::MeshAssetWriter::FinishSlots(), {});

			if (!TestFalse(TEXT("Fails"), Written.HasError()))
			{
				AddError(Written.GetError());
				return;
			}

			const UStaticMesh& Mesh = *Written.GetValue();

			Perihelion::NameLists::TestSameNames(*this, TEXT("Slots"), SlotNames(Mesh), TArray<FName>{TEXT("MI_Finish_CoatedBody"), TEXT("MI_Finish_PerforatedGrille")});
			TestTrue(TEXT("Nanite"), Mesh.GetNaniteSettings().bEnabled);
			TestEqual(TEXT("Triangles"), Mesh.GetMeshDescription(0)->Triangles().Num(), TriangleCount(Cabinet));

			// 0.5 m deep toward the audience (-X) with the grille 1 cm proud, 0.6 m across (Y), 0.9 m up (Z) from the
			// floor.
			const FBox Bounds = Mesh.GetBoundingBox();
			TestEqual(TEXT("Bounds' minimum"), Bounds.Min, FVector(-26.0, -30.0, 0.0), 0.1);
			TestEqual(TEXT("Bounds' maximum"), Bounds.Max, FVector(25.0, 30.0, 90.0), 0.1);
		});

		It(TEXT("fails, naming the mesh, the slot and the material, for a slot whose material the run has not written"), [this]() {
			const Perihelion::FTransientDynamicMesh Cabinet;
			ModelCabinet(Cabinet);
			Perihelion::FGeneratorContext Context;

			const TValueOrError<UStaticMesh*, FString> Written = WriteStaticMesh(Context, SpecMesh, Cabinet, UnwrittenFinishSlots(), {});

			TestTrue(TEXT("Fails"), Written.HasError());
			TestTrue(TEXT("Names the mesh, the slot and the material"),
				Written.HasError() && Written.GetError().Contains(SpecMesh) && Written.GetError().Contains(TEXT("MI_Finish_CoatedBody")) && Written.GetError().Contains(TEXT("MI_DynamicMeshAssetWriterSpecUnwritten")));
		});

		It(TEXT("builds the fallback of a thin member with every triangle"), [this]() {
			const Perihelion::FTransientDynamicMesh Cabinet;
			ModelCabinet(Cabinet);
			Perihelion::FGeneratorContext Context;

			const TValueOrError<UStaticMesh*, FString> Written = WriteStaticMesh(Context, SpecMesh, Cabinet, Perihelion::MeshAssetWriter::FinishSlots(), Perihelion::MeshAssetWriter::Thin);

			if (!TestFalse(TEXT("Fails"), Written.HasError()))
			{
				AddError(Written.GetError());
				return;
			}

			FAssetCompilingManager::Get().FinishAllCompilation();
			const FStaticMeshRenderData* const RenderData = Written.GetValue()->GetRenderData();

			if (TestNotNull(TEXT("Render data"), RenderData))
			{
				TestEqual(TEXT("The fallback's triangles"), static_cast<int32>(RenderData->LODResources[0].GetNumTriangles()), TriangleCount(Cabinet));
			}
		});

		// The cabinet's bounds are 51 by 60 by 90 cm, 26,100 cm² of box, less than twice its triangles' area, so the
		// Nanite builder's scale is a hundredth of the root of 26,100 cm².
		for (const TTuple<const TCHAR*, Perihelion::FMeshAssetSettings, double> Case : {MakeTuple(TEXT("a thin member within 1 mm"), Perihelion::MeshAssetWriter::Thin, 0.1), MakeTuple(TEXT("a solid body within 3 mm"), Perihelion::MeshAssetWriter::Solid, 0.3)})
		{
			It(FString::Printf(TEXT("builds the ray tracing proxy of %s"), Case.Get<0>()), [this, Case]() {
				const Perihelion::FTransientDynamicMesh Cabinet;
				ModelCabinet(Cabinet);
				Perihelion::FGeneratorContext Context;

				const TValueOrError<UStaticMesh*, FString> Written = WriteStaticMesh(Context, SpecMesh, Cabinet, Perihelion::MeshAssetWriter::FinishSlots(), Case.Get<1>());

				if (!TestFalse(TEXT("Fails"), Written.HasError()))
				{
					AddError(Written.GetError());
					return;
				}

				const FMeshRayTracingProxySettings& Proxy = Written.GetValue()->GetRayTracingProxySettings();
				TestEqual(TEXT("Reduced to an error"), Proxy.FallbackTarget, ENaniteFallbackTarget::RelativeError);
				TestEqual(TEXT("The error, centimetres"), Proxy.FallbackRelativeError * 0.01 * FMath::Sqrt(26100.0), Case.Get<2>(), 0.001);
			});
		}

		It(TEXT("holds a solid body's fallback, which its collision is, to the same 3 mm as its ray tracing proxy"), [this]() {
			const Perihelion::FTransientDynamicMesh Cabinet;
			ModelCabinet(Cabinet);
			Perihelion::FGeneratorContext Context;

			const TValueOrError<UStaticMesh*, FString> Written = WriteStaticMesh(Context, SpecMesh, Cabinet, Perihelion::MeshAssetWriter::FinishSlots(), Perihelion::MeshAssetWriter::Solid);

			if (!TestFalse(TEXT("Fails"), Written.HasError()))
			{
				AddError(Written.GetError());
				return;
			}

			const FMeshNaniteSettings& Fallback = Written.GetValue()->GetNaniteSettings();
			TestEqual(TEXT("Reduced to an error"), Fallback.FallbackTarget, ENaniteFallbackTarget::RelativeError);
			TestEqual(TEXT("The error, centimetres"), Fallback.FallbackRelativeError * 0.01 * FMath::Sqrt(26100.0), 0.3, 0.001);
		});

		It(TEXT("fails, in Geometry Script's words, for a mesh a call on it failed on"), [this]() {
			// Geometry Script logs the failure too, in the editor's language; its name for the missing input is the
			// same in every language.
			AddExpectedMessagePlain(TEXT("ApplyMeshBoolean: ToolMesh"), ELogVerbosity::Error, EAutomationExpectedMessageFlags::Contains, 1);
			const Perihelion::FTransientDynamicMesh Cabinet;
			ModelCabinet(Cabinet);
			UGeometryScriptLibrary_MeshBooleanFunctions::ApplyMeshBoolean(Cabinet.Get(), FTransform::Identity, nullptr, FTransform::Identity, EGeometryScriptBooleanOperation::Subtract, {}, Cabinet.Debug());
			Perihelion::FGeneratorContext Context;

			const TValueOrError<UStaticMesh*, FString> Written = WriteStaticMesh(Context, SpecMesh, Cabinet, Perihelion::MeshAssetWriter::FinishSlots(), {});

			TestTrue(TEXT("Fails"), Written.HasError());
			TestTrue(TEXT("Says why"), Written.HasError() && Written.GetError().Contains(TEXT("ApplyMeshBoolean: ToolMesh")));
		});
	});
}

#endif
