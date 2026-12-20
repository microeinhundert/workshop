#include "DynamicMesh/DynamicMesh3.h"
#include "Misc/AutomationTest.h"
#include "StaticMeshAttributes.h"
#include "VectorUtil.h"

#include "Perihelion/Private/Venue/VenueAssets.h"
#include "Perihelion/Private/Venue/VenueLayout.h"
#include "StageAssets.h"
#include "StageSpace.h"
#include "Venue/VenueMeshAsset.h"
#include "Venue/VenueMeshes.h"
#include "Venue/VenueModels.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FVenueMeshesSpec, "Perihelion.VenueMeshes", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** The design's tolerance, a millimetre, in the model's centimetres. */
static constexpr double Millimetre = 0.1;

/** A model's bounds in the stage plan, in metres. */
static FBox PlanBounds(const Perihelion::FVenueModel& Model)
{
	const UE::Geometry::FAxisAlignedBox3d Bounds = Model.Mesh().GetBounds();

	return FBox(Bounds.Min / 100.0, Bounds.Max / 100.0);
}

/** The slot names a model draws with. */
static TArray<FName> SlotNames(const Perihelion::FVenueModel& Model)
{
	TArray<FName> Names;

	for (const Perihelion::FMeshSlot& Slot : Perihelion::VenueMeshAsset::UsedSlots(Model))
	{
		Names.Add(Slot.Slot);
	}

	return Names;
}

/** The registered mesh of a name. */
static const Perihelion::VenueMeshes::FVenueMesh* FindMesh(const TArray<Perihelion::VenueMeshes::FVenueMesh>& Meshes, const FString& Name)
{
	return Meshes.FindByPredicate([&Name](const Perihelion::VenueMeshes::FVenueMesh& Mesh) {
		return Mesh.Name == Name;
	});
}

END_DEFINE_SPEC(FVenueMeshesSpec)

void FVenueMeshesSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("VenueMeshAsset"), [this]() {
		It(TEXT("carries a modelled box into Unreal's world through StageSpace"), [this]() {
			FVenueModel Model = FVenueModel::WithFinishes();
			Model.Box(SlotOf(EFinish::Matte), FVector(1.0, 2.0, 3.0), FVector(1.0, 2.0, 4.0));

			const FMeshDescription Description = VenueMeshAsset::Describe(Model);
			const FBox Bounds = Description.ComputeBoundingBox();
			const FBox Expected = FBox(TArray<FVector>{StageSpace::Position(FVector(0.5, 1.0, 1.0)), StageSpace::Position(FVector(1.5, 3.0, 5.0))});

			TestEqual(TEXT("Min"), Bounds.Min, Expected.Min, Millimetre);
			TestEqual(TEXT("Max"), Bounds.Max, Expected.Max, Millimetre);
		});

		It(TEXT("keeps every triangle facing the way its normals do"), [this]() {
			FVenueModel Model = FVenueModel::WithFinishes();
			Model.Box(SlotOf(EFinish::Matte), FVector::ZeroVector, FVector(1.0, 1.0, 1.0));
			Model.RoundedBox(SlotOf(EFinish::CoatedBody), FVector(3.0, 0.0, 0.0), FVector(1.0, 1.0, 1.0), 0.1);
			Model.Tube(SlotOf(EFinish::MachinedTrim), FVector(6.0, 0.0, 0.0), FVector(6.0, 2.0, 1.0), 0.05);

			const FMeshDescription Description = VenueMeshAsset::Describe(Model);
			const FStaticMeshConstAttributes Attributes(Description);
			const TVertexAttributesConstRef<FVector3f> Positions = Attributes.GetVertexPositions();
			const TVertexInstanceAttributesConstRef<FVector3f> Normals = Attributes.GetVertexInstanceNormals();
			int32 Disagreeing = 0;

			for (const FTriangleID Triangle : Description.Triangles().GetElementIDs())
			{
				const TArrayView<const FVertexInstanceID> Corners = Description.GetTriangleVertexInstances(Triangle);
				const FVector3f Facing = UE::Geometry::VectorUtil::Normal(Positions[Description.GetVertexInstanceVertex(Corners[0])], Positions[Description.GetVertexInstanceVertex(Corners[1])], Positions[Description.GetVertexInstanceVertex(Corners[2])]);
				const FVector3f Normal = Normals[Corners[0]] + Normals[Corners[1]] + Normals[Corners[2]];

				Disagreeing += Facing.Dot(Normal) <= 0.0f ? 1 : 0;
			}

			TestEqual(TEXT("Triangles facing against their normals"), Disagreeing, 0);
			TestEqual(TEXT("Triangles"), Description.Triangles().Num(), Model.Mesh().TriangleCount());
		});

		It(TEXT("gives each slot a shape uses one polygon group, named after it, in slot order"), [this]() {
			FVenueModel Model = FVenueModel::WithFinishes();
			Model.Box(SlotOf(EFinish::Matte), FVector::ZeroVector, FVector(1.0, 1.0, 1.0));
			Model.Box(SlotOf(EFinish::CoatedBody), FVector(2.0, 0.0, 0.0), FVector(1.0, 1.0, 1.0));

			const FMeshDescription Description = VenueMeshAsset::Describe(Model);
			const FStaticMeshConstAttributes Attributes(Description);
			TArray<FName> Groups;

			for (const FPolygonGroupID Group : Description.PolygonGroups().GetElementIDs())
			{
				Groups.Add(Attributes.GetPolygonGroupMaterialSlotNames()[Group]);
			}

			TestEqual(TEXT("Groups"), Groups, TArray<FName>{FinishName(EFinish::CoatedBody), FinishName(EFinish::Matte)});
		});
	});

	Describe(TEXT("Truss"), [this]() {
		It(TEXT("is as long as its kind and as deep as its section with its chords"), [this]() {
			const VenueLayout::FTrussSection Section = VenueLayout::TrussSection(VenueLayout::ETrussSection::Standard);
			const FBox Bounds = PlanBounds(VenueModels::Truss({.Length = 9.0}));
			const double Coupler = 1.3 * Section.ChordRadius;

			TestEqual(TEXT("Length"), Bounds.GetSize().X, 9.0, 0.001);
			TestEqual(TEXT("Height"), Bounds.GetSize().Y, Section.Height + 2.0 * Coupler, 0.001);
			TestEqual(TEXT("Depth"), Bounds.GetSize().Z, Section.Depth + 2.0 * Coupler, 0.001);
			TestEqual(TEXT("Centred"), Bounds.GetCenter(), FVector::ZeroVector, 0.001);
		});

		It(TEXT("draws its chords and verticals in machined trim and its bracing in the coated body"), [this]() {
			TestEqual(TEXT("Slots"), SlotNames(VenueModels::Truss({.Length = 2.874, .Section = VenueLayout::ETrussSection::Stand})), TArray<FName>{FinishName(EFinish::CoatedBody), FinishName(EFinish::MachinedTrim)});
		});
	});

	Describe(TEXT("PA cabinet"), [this]() {
		It(TEXT("is 1.62 m across its locking pins, 55.3 cm tall and 1.09 m deep from its feet to its grille's screws"), [this]() {
			const FBox Bounds = PlanBounds(VenueModels::PaCabinet());

			TestEqual(TEXT("Width"), Bounds.GetSize().X, 1.622, 0.001);
			TestEqual(TEXT("Height"), Bounds.GetSize().Y, 0.553, 0.001);
			TestEqual(TEXT("Back"), Bounds.Min.Z, -0.541, 0.001);
			TestEqual(TEXT("Front"), Bounds.Max.Z, 0.552, 0.001);
		});
	});

	Describe(TEXT("Hall"), [this]() {
		It(TEXT("runs from its upstage end to a metre behind the back wall, its walls rising to the ceiling's top"), [this]() {
			const FBox Bounds = PlanBounds(VenueModels::Hall());

			TestEqual(TEXT("Top"), Bounds.Max.Y, VenueLayout::CeilingHeight + 0.3, 0.001);
			TestEqual(TEXT("Hall's far end"), Bounds.Max.Z, VenueLayout::HallEnd, 0.001);
			TestEqual(TEXT("Upstage end"), Bounds.Min.Z, VenueLayout::UpstageEnd, 0.001);
		});
	});

	Describe(TEXT("Registry"), [this]() {
		It(TEXT("writes a truss mesh for every kind, the props' included, under the names the props place"), [this]() {
			const TArray<VenueMeshes::FVenueMesh> Meshes = VenueMeshes::All();

			for (const TCHAR* const Name : {TEXT("SM_Truss_900"), TEXT("SM_Truss_9600"), TEXT("SM_Truss_1600"), TEXT("SM_Truss_954"), TEXT("SM_Truss_2600"), TEXT("SM_TrussTower_1800"), TEXT("SM_TrussStand_287")})
			{
				TestNotNull(Name, FindMesh(Meshes, Name));
			}
		});

		It(TEXT("builds opaque meshes with Nanite, thin ones keeping every triangle, and emissive faces without it"), [this]() {
			TestTrue(TEXT("Solid is Nanite"), VenueMeshes::Settings(VenueMeshes::ESurface::Solid).bIsNanite);
			TestTrue(TEXT("Thin is Nanite"), VenueMeshes::Settings(VenueMeshes::ESurface::Thin).bIsNanite);
			TestTrue(TEXT("Thin keeps every triangle"), VenueMeshes::Settings(VenueMeshes::ESurface::Thin).bKeepsEveryTriangle);
			TestFalse(TEXT("Emissive is not Nanite"), VenueMeshes::Settings(VenueMeshes::ESurface::Emissive).bIsNanite);

			const TArray<VenueMeshes::FVenueMesh> Meshes = VenueMeshes::All();
			const VenueMeshes::FVenueMesh* const Screens = FindMesh(Meshes, VenueAssets::ScreensMesh);
			const VenueMeshes::FVenueMesh* const Truss = FindMesh(Meshes, TEXT("SM_Truss_900"));

			if (TestNotNull(TEXT("Screens"), Screens) && TestNotNull(TEXT("Truss"), Truss))
			{
				TestEqual(TEXT("Screens are emissive"), Screens->Surface, VenueMeshes::ESurface::Emissive);
				TestEqual(TEXT("Trusses are thin"), Truss->Surface, VenueMeshes::ESurface::Thin);
			}
		});

		It(TEXT("draws the screens with their own materials, one slot each"), [this]() {
			TestEqual(TEXT("Screens"), SlotNames(VenueModels::Screens()), TArray<FName>{VenueAssets::Slots::Led, VenueAssets::Slots::Strip, VenueAssets::Slots::SpineLed, VenueAssets::Slots::Canopy});
			TestEqual(TEXT("Rail screen"), SlotNames(VenueModels::RailScreen()), TArray<FName>{VenueAssets::Slots::Led});
			TestEqual(TEXT("Batten screens"), SlotNames(VenueModels::BattenScreen()), TArray<FName>{VenueAssets::Slots::Ribbon});
		});
	});
}

#endif
