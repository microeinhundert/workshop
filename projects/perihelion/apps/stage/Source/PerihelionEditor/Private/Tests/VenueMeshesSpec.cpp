#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAABBTree3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "Misc/AutomationTest.h"
#include "StaticMeshAttributes.h"

#include "HallLayout.h"
#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/SurfaceLayout.h"
#include "ScreenAtlas.h"
#include "StageAssets.h"
#include "StageSpace.h"
#include "Tests/MeshFacts.h"
#include "Tests/NameLists.h"
#include "Venue/VenueMeshes.h"
#include "Venue/VenueModels.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The venue's meshes against the design sheet: their size, the material
 * each part is drawn with, and the catalogue the `Venue` step writes.
 */
BEGIN_DEFINE_SPEC(FVenueMeshesSpec, "Perihelion.VenueMeshes", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The catalogue's mesh of a name.
 */
static const Perihelion::FPlanMesh* FindMesh(const TArray<Perihelion::FPlanMesh>& Catalogue, const FString& Name)
{
	return Catalogue.FindByPredicate([&Name](const Perihelion::FPlanMesh& Mesh) {
		return Mesh.Name == Name;
	});
}

/**
 * The slot names a catalogue's mesh draws with, as the asset will have them.
 */
static TArray<FName> SlotNames(const Perihelion::FPlanMesh& Mesh)
{
	TValueOrError<FMeshDescription, FString> Description = Perihelion::DynamicMeshAssetWriter::ToMeshDescription(Mesh.Model().InWorld(Mesh.Slots), Mesh.Slots);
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

/**
 * The slot names a catalogue's mesh of a name draws with.
 */
TArray<FName> SlotNamesOf(const TArray<Perihelion::FPlanMesh>& Catalogue, const FString& Name)
{
	const Perihelion::FPlanMesh* const Mesh = FindMesh(Catalogue, Name);

	return TestNotNull(*Name, Mesh) ? SlotNames(*Mesh) : TArray<FName>{};
}

/**
 * Whether a model stands between an eye and a point, each a place on the
 * plan in metres; a millimetre before the point counts as the point itself.
 */
static bool IsHidden(const UE::Geometry::FDynamicMeshAABBTree3& Model, const FVector& Eye, const FVector& Point)
{
	const FVector Sight = (Point - Eye) * Perihelion::StageSpace::CentimetresPerMetre;
	const FRay3d Ray(Eye * Perihelion::StageSpace::CentimetresPerMetre, Sight.GetSafeNormal());

	return Model.TestAnyHitTriangle(Ray, UE::Geometry::IMeshSpatial::FQueryOptions(Sight.Length() - 0.1));
}

END_DEFINE_SPEC(FVenueMeshesSpec)

void FVenueMeshesSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("Truss"), [this]() {
		It(TEXT("is as long as its kind, 61.4 cm tall over its couplers and 65.4 cm deep over them, its spigot pins standing out of them"), [this]() {
			// The standard section: chords 52 by 56 cm apart between centres, its
			// couplers 93.6 mm across, its pins 12 mm out of them with their heads.
			const FBox Bounds = Perihelion::MeshFacts::PlanBounds(VenueModels::Truss({.Length = 9.0}));

			TestEqual(TEXT("Length"), Bounds.GetSize().X, 9.0, 0.001);
			TestEqual(TEXT("Height"), Bounds.GetSize().Y, 0.6136, 0.001);
			TestTrue(FString::Printf(TEXT("Depth %.4f over the couplers and the pins' heads"), Bounds.GetSize().Z), Bounds.GetSize().Z > 0.6536 && Bounds.GetSize().Z < 0.6536 + 2.0 * 0.025);
			TestEqual(TEXT("Centred"), Bounds.GetCenter(), FVector::ZeroVector, 0.001);
		});

		It(TEXT("draws its chords and verticals in machined trim and its bracing in the coated body"), [this]() {
			NameLists::TestSameNames(*this, TEXT("Slots"), SlotNamesOf(VenueMeshes::Catalogue(), StageAssets::TrussMesh({.Length = 2.874, .Section = VenueLayout::ETrussSection::Stand})),
				TArray<FName>{FName(StageAssets::FinishMaterial(EFinish::CoatedBody)), FName(StageAssets::FinishMaterial(EFinish::MachinedTrim))});
		});

		// The standard section's braces are 20 mm tubes on 25 mm chords; a diagonal
		// leaves its chord at 45 degrees, a brace across at 90, a shallow one at 25.
		for (const double Degrees : {90.0, 45.0, 25.0})
		{
			It(FString::Printf(TEXT("lays its welds in the corner where a brace meets its chord at %.0f degrees, out from both tubes by a third of the bead"), Degrees), [this, Degrees]() {
				const FVector OnChord(1.0, 0.2, -0.3);
				const FVector Direction(FMath::Cos(FMath::DegreesToRadians(Degrees)), FMath::Sin(FMath::DegreesToRadians(Degrees)), 0.0);
				constexpr double BraceRadius = 0.01;
				constexpr double ChordRadius = 0.0125;
				const double Out = 0.3 * VenueModels::WeldSize;

				const TArray<FVector> Saddle = VenueModels::WeldSaddle(OnChord, Direction, BraceRadius, ChordRadius);
				int32 Astray = 0;

				for (const FVector& Point : Saddle)
				{
					const double FromBrace = FMath::PointDistToLine(Point, Direction, OnChord);
					const double FromChord = FMath::PointDistToLine(Point, FVector::XAxisVector, OnChord);
					const bool bOutOfTheChord = FVector::DotProduct(Point - OnChord, Direction) > 0.0;
					Astray += bOutOfTheChord && FMath::IsNearlyEqual(FromBrace, BraceRadius + Out, 1e-5) && FMath::IsNearlyEqual(FromChord, ChordRadius + Out, 1e-5) ? 0 : 1;
				}

				TestTrue(TEXT("Points around the brace"), Saddle.Num() >= 12);
				TestEqual(TEXT("Closed"), Saddle[0], Saddle.Last(), 1e-6);
				TestEqual(TEXT("Points not in the corner"), Astray, 0);
			});
		}
	});

	Describe(TEXT("PA cabinet"), [this]() {
		It(TEXT("is 1.62 m across its locking pins, 55.3 cm tall and 1.09 m deep from its feet to its grille's screws"), [this]() {
			const FBox Bounds = Perihelion::MeshFacts::PlanBounds(VenueModels::PaCabinet());

			TestEqual(TEXT("Width"), Bounds.GetSize().X, 1.622, 0.001);
			TestEqual(TEXT("Height"), Bounds.GetSize().Y, 0.553, 0.001);
			TestEqual(TEXT("Back"), Bounds.Min.Z, -0.541, 0.001);
			TestEqual(TEXT("Front"), Bounds.Max.Z, 0.552, 0.001);
		});
	});

	Describe(TEXT("Hall"), [this]() {
		It(TEXT("lays its floor from outer wall to outer wall and stands its back wall on the rake's end"), [this]() {
			const FBox Bounds = Perihelion::MeshFacts::PlanBounds(VenueModels::Hall());

			TestEqual(TEXT("Upstage end"), Bounds.Min.Z, VenueLayout::UpstageEnd, 0.001);
			TestEqual(TEXT("Far end"), Bounds.Max.Z, VenueLayout::HallEnd, 0.001);
			TestEqual(TEXT("Width"), Bounds.GetSize().X, 99.0, 0.001);
			TestEqual(TEXT("The back wall's top"), Bounds.Max.Y, 3.6, 0.001);
		});

		It(TEXT("leaves the four portals open in its back wall"), [this]() {
			const FPlanModel Hall = VenueModels::Hall();
			const UE::Geometry::FDynamicMeshAABBTree3 Tree(&Hall.Mesh());

			for (const double X : {-28.0, -12.0, 12.0, 28.0})
			{
				TestFalse(FString::Printf(TEXT("A wall across the portal at x %.0f"), X), IsHidden(Tree, FVector(X, 2.8, 60.0), FVector(X, 2.8, 77.0)));
			}

			TestTrue(TEXT("A wall between them"), IsHidden(Tree, FVector(0.0, 2.8, 60.0), FVector(0.0, 2.8, 77.0)));
		});

		It(TEXT("draws the floor and the wall with their own materials"), [this]() {
			NameLists::TestSameNames(*this, TEXT("Slots"), SlotNamesOf(VenueMeshes::Catalogue(), StageAssets::HallMesh), TArray<FName>{StageAssets::FloorMaterial, StageAssets::ConcreteMaterial});
		});
	});

	Describe(TEXT("Exit signs"), [this]() {
		It(TEXT("show one face each, where the layout hangs them and looking the way it turns them"), [this]() {
			const FPlanModel Screens = VenueModels::Screens();
			const UE::Geometry::FDynamicMesh3& Mesh = Screens.Mesh();
			int32 Triangles = 0;

			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				if (Mesh.Attributes()->GetMaterialID()->GetValue(Triangle) != static_cast<int32>(VenueModels::EScreen::ExitSign))
				{
					continue;
				}

				const FVector Middle = Mesh.GetTriCentroid(Triangle) / StageSpace::CentimetresPerMetre;
				Triangles++;
				TestTrue(FString::Printf(TEXT("A face at %s"), *Middle.ToCompactString()), HallLayout::ExitSigns().ContainsByPredicate([&](const FTransform& Sign) {
					const FVector Own = Sign.InverseTransformPosition(Middle);

					return FMath::Abs(Own.Z) < 1e-3 && FMath::Abs(Own.X) < VenueLayout::ExitSignWidth / 2.0 && FMath::Abs(Own.Y) < VenueLayout::ExitSignTall / 2.0 && Sign.InverseTransformVectorNoScale(Mesh.GetTriNormal(Triangle)).Z > 0.999;
				}));
			}

			TestEqual(TEXT("Triangles of a rectangle to a sign"), Triangles, 2 * HallLayout::ExitSigns().Num());
		});
	});

	Describe(TEXT("LED faces"), [this]() {
		It(TEXT("are laid out each on its own rectangle of the atlas, a texel to two LEDs, the right way round"), [this]() {
			double Texels = 0.0;

			for (const FPlanModel& Model : {VenueModels::Screens(), VenueModels::RailScreen(), VenueModels::BattenScreen()})
			{
				const UE::Geometry::FDynamicMesh3& Mesh = Model.Mesh();
				const UE::Geometry::FDynamicMeshUVOverlay& Atlas = *Mesh.Attributes()->GetUVLayer(SurfaceLayout::AtlasLayer);

				for (const int32 Triangle : Mesh.TriangleIndicesItr())
				{
					if (!Atlas.IsSetTriangle(Triangle))
					{
						continue;
					}

					FVector2f A;
					FVector2f B;
					FVector2f C;
					Atlas.GetTriElements(Triangle, A, B, C);
					const FVector2D Size(ScreenAtlas::Size);
					const double Covered = 0.5 * FMath::Abs(FVector2D::CrossProduct(FVector2D(B - A) * Size, FVector2D(C - A) * Size));
					const double Metres = Mesh.GetTriArea(Triangle) / FMath::Square(StageSpace::CentimetresPerMetre);
					TestEqual(TEXT("texels a square metre"), Covered / Metres, 484.0, 0.5);
					TestFalse(TEXT("mirrored"), SurfaceLayout::IsMirrored(Mesh, SurfaceLayout::AtlasLayer, Triangle));
					Texels += Covered;
				}
			}

			double Expected = 0.0;

			for (const ScreenAtlas::FFace& Face : ScreenAtlas::Faces())
			{
				Expected += Face.Carrier.Index == 0 ? Face.Texels.X * Face.Texels.Y : 0.0;
			}

			TestEqual(TEXT("texels in all"), Texels, Expected, 1.0);
		});
	});

	Describe(TEXT("Platform"), [this]() {
		It(TEXT("draws its panels' tops as the deck, its lip's nosing as rubber and the rest black"), [this]() {
			NameLists::TestSameNames(*this, TEXT("Slots"), SlotNamesOf(VenueMeshes::Catalogue(), StageAssets::PlatformMesh), TArray<FName>{StageAssets::BlackMaterial, StageAssets::DeckMaterial, StageAssets::RubberMaterial});
		});

		It(TEXT("lays the deck's top 1.47 m above the floor, out to the apron's edge"), [this]() {
			const FPlanModel Platform = VenueModels::Platform();
			const UE::Geometry::FDynamicMesh3& Mesh = Platform.Mesh();
			FBox Deck(ForceInit);

			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				if (Mesh.Attributes()->GetMaterialID()->GetValue(Triangle) == static_cast<int32>(VenueModels::EPlatformSurface::Deck))
				{
					const UE::Geometry::FIndex3i Corners = Mesh.GetTriangle(Triangle);
					Deck += Mesh.GetVertex(Corners.A) / StageSpace::CentimetresPerMetre;
					Deck += Mesh.GetVertex(Corners.B) / StageSpace::CentimetresPerMetre;
					Deck += Mesh.GetVertex(Corners.C) / StageSpace::CentimetresPerMetre;
				}
			}

			TestEqual(TEXT("The deck's top"), Deck.Max.Y, 1.47, 0.0005);
			TestEqual(TEXT("The deck's flatness"), Deck.Max.Y - Deck.Min.Y, 0.0, 0.0005);
			TestEqual(TEXT("Its downstage edge, within its panels' rounding"), Deck.Max.Z, VenueLayout::ApronEdge, 0.005);
			TestEqual(TEXT("Its width, within its panels' rounding"), Deck.GetSize().X, 83.0, 0.01);
		});
	});

	Describe(TEXT("Catalogue"), [this]() {
		It(TEXT("writes a truss mesh for every kind, the props' included, under the names the parts place"), [this]() {
			const TArray<FPlanMesh> Catalogue = VenueMeshes::Catalogue();

			for (const VenueLayout::FTrussType& Type : VenueLayout::TrussTypes())
			{
				TestNotNull(*StageAssets::TrussMesh(Type), FindMesh(Catalogue, StageAssets::TrussMesh(Type)));
			}

			for (const TCHAR* const Name : {TEXT("SM_Truss_900"), TEXT("SM_Truss_9600"), TEXT("SM_Truss_1600"), TEXT("SM_Truss_2600"), TEXT("SM_TrussTower_1800"), TEXT("SM_TrussStand_287")})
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

			NameLists::TestSameNames(
				*this, TEXT("Screens"), SlotNamesOf(Catalogue, StageAssets::ScreensMesh), TArray<FName>{StageAssets::LedMaterial, StageAssets::StripMaterial, StageAssets::SpineLedMaterial, StageAssets::CanopyMaterial, StageAssets::ExitSignMaterial});
			NameLists::TestSameNames(*this, TEXT("Rail screen"), SlotNamesOf(Catalogue, StageAssets::RailScreenMesh), TArray<FName>{StageAssets::LedMaterial});
			NameLists::TestSameNames(*this, TEXT("Batten screens"), SlotNamesOf(Catalogue, StageAssets::BattenScreenMesh), TArray<FName>{StageAssets::LedMaterial});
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
