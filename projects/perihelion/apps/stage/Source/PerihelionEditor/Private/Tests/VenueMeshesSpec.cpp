#include "DynamicMesh/DynamicMesh3.h"
#include "Misc/AutomationTest.h"
#include "StaticMeshAttributes.h"

#include "Kernel/DynamicMeshAssetWriter.h"
#include "StageAssets.h"
#include "Venue/VenueMeshes.h"
#include "Venue/VenueModels.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FVenueMeshesSpec, "Perihelion.VenueMeshes", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** A model's bounds in the stage plan, in metres. */
static FBox PlanBounds(const Perihelion::FPlanModel& Model)
{
	const UE::Geometry::FAxisAlignedBox3d Bounds = Model.Mesh().GetBounds();

	return FBox(Bounds.Min / 100.0, Bounds.Max / 100.0);
}

/** The catalogue's mesh of a name. */
static const Perihelion::FPlanMesh* FindMesh(const TArray<Perihelion::FPlanMesh>& Catalogue, const FString& Name)
{
	return Catalogue.FindByPredicate([&Name](const Perihelion::FPlanMesh& Mesh) {
		return Mesh.Name == Name;
	});
}

/** The slot names a catalogue's mesh draws with, as the asset will have them. */
static TArray<FName> SlotNames(const Perihelion::FPlanMesh& Mesh)
{
	const Perihelion::FPlanModel Model = Mesh.Model();
	TValueOrError<FMeshDescription, FString> Description = Perihelion::DynamicMeshAssetWriter::ToMeshDescription(Model.InWorld(Mesh.Slots), Mesh.Slots);
	TArray<FName> Names;

	if (Description.HasValue())
	{
		const FStaticMeshConstAttributes Attributes(Description.GetValue());

		for (const FPolygonGroupID Group : Description.GetValue().PolygonGroups().GetElementIDs())
		{
			Names.Add(Attributes.GetPolygonGroupMaterialSlotNames()[Group]);
		}
	}

	return Names;
}

/** The slot names a catalogue's mesh of a name draws with. */
TArray<FName> SlotNamesOf(const TArray<Perihelion::FPlanMesh>& Catalogue, const FString& Name)
{
	const Perihelion::FPlanMesh* const Mesh = FindMesh(Catalogue, Name);

	return TestNotNull(*Name, Mesh) ? SlotNames(*Mesh) : TArray<FName>{};
}

END_DEFINE_SPEC(FVenueMeshesSpec)

void FVenueMeshesSpec::Define()
{
	using namespace Perihelion;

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
			TestEqual(TEXT("Slots"), SlotNamesOf(VenueMeshes::Catalogue(), StageAssets::TrussMesh({.Length = 2.874, .Section = VenueLayout::ETrussSection::Stand})),
				TArray<FName>{FName(StageAssets::FinishMaterial(EFinish::CoatedBody)), FName(StageAssets::FinishMaterial(EFinish::MachinedTrim))});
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

		It(TEXT("draws the floor, walls, ceiling and black trim with their own materials"), [this]() {
			TestEqual(TEXT("Slots"), SlotNamesOf(VenueMeshes::Catalogue(), StageAssets::HallMesh), TArray<FName>{StageAssets::FloorMaterial, StageAssets::WallMaterial, StageAssets::CeilingMaterial, StageAssets::BlackMaterial});
		});
	});

	Describe(TEXT("Catalogue"), [this]() {
		It(TEXT("writes a truss mesh for every kind, the props' included, under the names the parts place"), [this]() {
			const TArray<FPlanMesh> Catalogue = VenueMeshes::Catalogue();

			for (const VenueLayout::FTrussType& Type : VenueLayout::TrussTypes())
			{
				TestNotNull(*StageAssets::TrussMesh(Type), FindMesh(Catalogue, StageAssets::TrussMesh(Type)));
			}

			for (const TCHAR* const Name : {TEXT("SM_Truss_900"), TEXT("SM_Truss_9600"), TEXT("SM_Truss_1600"), TEXT("SM_Truss_954"), TEXT("SM_Truss_2600"), TEXT("SM_TrussTower_1800"), TEXT("SM_TrussStand_287")})
			{
				TestNotNull(Name, FindMesh(Catalogue, Name));
			}
		});

		It(TEXT("builds the screens, and only they, without Nanite, and the trusses with it, keeping every triangle"), [this]() {
			const TArray<FPlanMesh> Catalogue = VenueMeshes::Catalogue();
			const FPlanMesh* const Truss = FindMesh(Catalogue, TEXT("SM_Truss_900"));

			for (const FPlanMesh& Mesh : Catalogue)
			{
				TestEqual(FString::Printf(TEXT("%s is Nanite"), *Mesh.Name), Mesh.Settings.bIsNanite, !StageAssets::IsEmissiveLightSource(Mesh.Name));
			}

			if (TestNotNull(TEXT("Truss"), Truss))
			{
				TestTrue(TEXT("Trusses keep every triangle"), Truss->Settings.bKeepsEveryTriangle);
			}
		});

		It(TEXT("draws the screens with their own materials, one slot each, named as the materials"), [this]() {
			const TArray<FPlanMesh> Catalogue = VenueMeshes::Catalogue();

			TestEqual(TEXT("Screens"), SlotNamesOf(Catalogue, StageAssets::ScreensMesh), TArray<FName>{StageAssets::LedMaterial, StageAssets::StripMaterial, StageAssets::SpineLedMaterial, StageAssets::CanopyMaterial});
			TestEqual(TEXT("Rail screen"), SlotNamesOf(Catalogue, StageAssets::RailScreenMesh), TArray<FName>{StageAssets::LedMaterial});
			TestEqual(TEXT("Batten screens"), SlotNamesOf(Catalogue, StageAssets::BattenScreenMesh), TArray<FName>{StageAssets::RibbonMaterial});
		});

		It(TEXT("names every mesh once"), [this]() {
			const TArray<FPlanMesh> Catalogue = VenueMeshes::Catalogue();

			for (int32 Index = 0; Index < Catalogue.Num(); ++Index)
			{
				TestEqual(*Catalogue[Index].Name, Catalogue.IndexOfByPredicate([&Name = Catalogue[Index].Name](const FPlanMesh& Mesh) {
					return Mesh.Name == Name;
				}),
					Index);
			}
		});
	});
}

#endif
