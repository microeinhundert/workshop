#include "Misc/AutomationTest.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "Engine/StaticMesh.h"
#include "GeometryScript/MeshBooleanFunctions.h"
#include "GeometryScript/MeshModelingFunctions.h"
#include "GeometryScript/MeshPrimitiveFunctions.h"
#include "StaticMeshAttributes.h"
#include "UDynamicMesh.h"

#include "Finish.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/MeshAssetWriter.h"
#include "Kernel/TransientDynamicMesh.h"
#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FDynamicMeshAssetWriterSpec, "Perihelion.DynamicMeshAssetWriter", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** The asset the Specs write, which no step of the Generator writes. */
static constexpr const TCHAR* SpecMesh = TEXT("SM_DynamicMeshAssetWriterSpec");

/**
 * Models a loudspeaker cabinet of the design's kind: a box 0.6 m across, 0.9 m high and 0.5 m deep with its edges rounded by 2 cm, in the coated body finish, and on its front, toward the
 * audience, a perforated grille 0.5 by 0.7 m and 1 cm proud, 0.1 m above the floor.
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

/** The triangles of a transient mesh. */
static int32 TriangleCount(const Perihelion::FTransientDynamicMesh& Mesh)
{
	int32 Count = 0;
	Mesh.Get()->ProcessMesh([&Count](const UE::Geometry::FDynamicMesh3& Read) {
		Count = Read.TriangleCount();
	});

	return Count;
}

/** A transient mesh's description, with the finishes' slots. */
static TValueOrError<FMeshDescription, FString> DescriptionOf(const Perihelion::FTransientDynamicMesh& Mesh)
{
	TOptional<TValueOrError<FMeshDescription, FString>> Description;
	Mesh.Get()->ProcessMesh([&Description](const UE::Geometry::FDynamicMesh3& Read) {
		Description.Emplace(Perihelion::DynamicMeshAssetWriter::ToMeshDescription(Read, Perihelion::MeshAssetWriter::FinishSlots()));
	});

	return MoveTemp(*Description);
}

/** The finishes' slots, each naming a material no run writes, so the Specs see the same whatever an earlier generate saved. */
static TArray<Perihelion::FMeshSlot> UnwrittenFinishSlots()
{
	TArray<Perihelion::FMeshSlot> Slots = Perihelion::MeshAssetWriter::FinishSlots();

	for (Perihelion::FMeshSlot& Slot : Slots)
	{
		Slot.Material = TEXT("MI_DynamicMeshAssetWriterSpecUnwritten");
	}

	return Slots;
}

/** The names of a static mesh's material slots, in their order. */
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

			TestEqual(TEXT("Polygon groups"), Groups, TArray<FName>{TEXT("MI_Finish_CoatedBody"), TEXT("MI_Finish_PerforatedGrille")});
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
			// The slots name a material no run writes, so both fall back to the engine's default material, whatever an earlier generate left under `Content/`.
			AddExpectedMessagePlain(TEXT("with the default material"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 2);

			const Perihelion::FTransientDynamicMesh Cabinet;
			ModelCabinet(Cabinet);
			Perihelion::FGeneratorContext Context;

			const TValueOrError<UStaticMesh*, FString> Written = WriteStaticMesh(Context, SpecMesh, Cabinet, UnwrittenFinishSlots(), {});

			if (!TestFalse(TEXT("Fails"), Written.HasError()))
			{
				AddError(Written.GetError());
				return;
			}

			const UStaticMesh& Mesh = *Written.GetValue();

			TestEqual(TEXT("Slots"), SlotNames(Mesh), TArray<FName>{TEXT("MI_Finish_CoatedBody"), TEXT("MI_Finish_PerforatedGrille")});
			TestTrue(TEXT("Nanite"), Mesh.GetNaniteSettings().bEnabled);
			TestEqual(TEXT("Triangles"), Mesh.GetMeshDescription(0)->Triangles().Num(), TriangleCount(Cabinet));

			// 0.5 m deep toward the audience (-X) with the grille 1 cm proud, 0.6 m across (Y), 0.9 m up (Z) from the floor.
			const FBox Bounds = Mesh.GetBoundingBox();
			TestEqual(TEXT("Bounds' minimum"), Bounds.Min, FVector(-26.0, -30.0, 0.0), 0.1);
			TestEqual(TEXT("Bounds' maximum"), Bounds.Max, FVector(25.0, 30.0, 90.0), 0.1);
		});

		It(TEXT("keeps every triangle in the fallback ray tracing reads for a thin member"), [this]() {
			AddExpectedMessagePlain(TEXT("with the default material"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 2);

			const Perihelion::FTransientDynamicMesh Cabinet;
			ModelCabinet(Cabinet);
			Perihelion::FGeneratorContext Context;

			const TValueOrError<UStaticMesh*, FString> Written = WriteStaticMesh(Context, SpecMesh, Cabinet, UnwrittenFinishSlots(), {.bKeepsEveryTriangle = true});

			if (!TestFalse(TEXT("Fails"), Written.HasError()))
			{
				AddError(Written.GetError());
				return;
			}

			// The engine's default share is already all of them, but its default target (Auto) ignores the share: the target is what keeps them.
			const FMeshNaniteSettings& Fallback = Written.GetValue()->GetNaniteSettings();
			const FMeshRayTracingProxySettings& RayTracing = Written.GetValue()->GetRayTracingProxySettings();
			TestTrue(TEXT("Fallback keeps a share of triangles"), Fallback.FallbackTarget == ENaniteFallbackTarget::PercentTriangles);
			TestEqual(TEXT("Fallback's share of triangles"), Fallback.FallbackPercentTriangles, 1.0f);
			TestTrue(TEXT("Ray tracing keeps a share of triangles"), RayTracing.FallbackTarget == ENaniteFallbackTarget::PercentTriangles);
			TestEqual(TEXT("Ray tracing's share of triangles"), RayTracing.FallbackPercentTriangles, 1.0f);
		});

		It(TEXT("fails, in Geometry Script's words, for a mesh a call on it failed on"), [this]() {
			// Geometry Script logs the failure too, in the editor's language; its name for the missing input is the same in every language.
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
