#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAABBTree3.h"
#include "Misc/AutomationTest.h"

#include "Hall/HallMeshes.h"
#include "Hall/HallModels.h"
#include "HallLayout.h"
#include "StageAssets.h"
#include "StageSpace.h"
#include "Tests/MeshFacts.h"
#include "Venue/VenueModels.h"
#include "VenueLayout.h"
#include "Views.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The hall's meshes against the design sheet: their size where it matters to the show, that they are modelled whole,
 * and what the Views see of the hall they make together.
 */
BEGIN_DEFINE_SPEC(FHallMeshesSpec, "Perihelion.HallMeshes", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * A mesh of the catalogue with a tree to ask it of.
 */
struct FModelled
{
	/**
	 * The mesh.
	 */
	TUniquePtr<Perihelion::FPlanModel> Model;

	/**
	 * Its triangles, by where they lie.
	 */
	TUniquePtr<UE::Geometry::FDynamicMeshAABBTree3> Tree;
};

/**
 * The hall's meshes by name, modelled for one test. They hold objects of the engine, which must be gone before it is:
 * a spec lives until the process ends.
 */
TMap<FString, FModelled> Modelled;

/**
 * Models every mesh of the hall.
 */
void ModelAll()
{
	if (!Modelled.IsEmpty())
	{
		return;
	}

	for (const Perihelion::FPlanMesh& Mesh : Perihelion::HallMeshes::Catalogue())
	{
		FModelled& Added = Modelled.Add(Mesh.Name);
		Added.Model = MakeUnique<Perihelion::FPlanModel>(Mesh.Model());
		Added.Tree = MakeUnique<UE::Geometry::FDynamicMeshAABBTree3>(&Added.Model->Mesh());
	}
}

/**
 * Whether anything of the hall but glass stands between an eye and a point, each a place on the plan in metres; what
 * lies within a centimetre of the point is the point's own.
 */
bool IsHidden(const FVector& Eye, const FVector& Point) const
{
	constexpr double Unit = Perihelion::StageSpace::CentimetresPerMetre;

	for (const Perihelion::HallLayout::FPiece& Piece : Perihelion::HallLayout::Pieces())
	{
		const FModelled* const Mesh = Piece.bIsGlass ? nullptr : Modelled.Find(Piece.Mesh);

		if (!Mesh)
		{
			continue;
		}

		for (const FTransform& Place : Piece.Places)
		{
			const FVector OwnEye = Place.InverseTransformPosition(Eye) * Unit;
			const FVector Sight = Place.InverseTransformPosition(Point) * Unit - OwnEye;

			if (Mesh->Tree->TestAnyHitTriangle(FRay3d(OwnEye, Sight.GetSafeNormal()), UE::Geometry::IMeshSpatial::FQueryOptions(Sight.Length() - 1.0)))
			{
				return true;
			}
		}
	}

	return false;
}

END_DEFINE_SPEC(FHallMeshesSpec)

void FHallMeshesSpec::Define()
{
	using namespace Perihelion;

	AfterEach([this]() {
		Modelled.Empty();
	});

	Describe(TEXT("The roof's steel"), [this]() {
		It(TEXT("stands between 24.3 and 32.1 m, a main truss on columns 98.4 m apart"), [this]() {
			const FBox Truss = MeshFacts::PlanBounds(HallModels::MainTruss());
			TestEqual(TEXT("Underside"), Truss.Min.Y, 24.3 - 0.08, 0.005);
			TestTrue(FString::Printf(TEXT("Top, %.3f m, under the deck"), Truss.Max.Y), Truss.Max.Y > 32.0 && Truss.Max.Y < 32.4);
			TestEqual(TEXT("Length"), Truss.GetSize().X, 97.8, 0.005);
			TestTrue(TEXT("As narrow as its chords and their plates"), Truss.GetSize().Z < 0.55);
		});

		It(TEXT("leaves 24 m clear: the rigging beam's flange lies at 24.000 m, under the trusses' bottom chords"), [this]() {
			const FPlanModel Beam = HallModels::RiggingBeam();
			const FBox Bounds = MeshFacts::PlanBounds(Beam);
			TestTrue(FString::Printf(TEXT("Its lowest bolt, %.3f m"), Bounds.Min.Y), Bounds.Min.Y > 23.98 && Bounds.Min.Y <= 24.0);
			TestEqual(TEXT("Its top"), Bounds.Max.Y, 24.3, 0.001);
			TestEqual(TEXT("Its length"), Bounds.GetSize().Z, 99.0, 0.001);
		});

		It(TEXT("carries a deck whose ribs show 13.5 cm deep from below"), [this]() {
			const FPlanModel Deck = HallModels::RoofDeck();
			const UE::Geometry::FDynamicMeshAABBTree3 Tree(&Deck.Mesh());
			double Lowest = TNumericLimits<double>::Max();
			double Highest = 0.0;

			// From a centimetre to the next, over two metres of the deck.
			for (int32 Z = -100; Z < 100; ++Z)
			{
				double Distance = 0.0;
				int32 Triangle = INDEX_NONE;
				FVector3d Weights;

				if (Tree.FindNearestHitTriangle(FRay3d(FVector(0.0, 3000.0, Z), FVector::YAxisVector), Distance, Triangle, Weights))
				{
					Lowest = FMath::Min(Lowest, 30.0 + Distance / 100.0);
					Highest = FMath::Max(Highest, 30.0 + Distance / 100.0);
				}
			}

			TestEqual(TEXT("The ribs' undersides"), Lowest, 32.4, 0.001);
			TestEqual(TEXT("The troughs between them"), Highest, 32.535, 0.001);
		});
	});

	Describe(TEXT("Every mesh"), [this]() {
		It(TEXT("of the catalogue is placed in the hall, and every piece has its mesh"), [this]() {
			const TArray<FPlanMesh> Catalogue = HallMeshes::Catalogue();
			TestTrue(TEXT("There are meshes"), Catalogue.Num() > 20);

			for (const FPlanMesh& Mesh : Catalogue)
			{
				TestTrue(*Mesh.Name, HallLayout::Pieces().ContainsByPredicate([&Mesh](const HallLayout::FPiece& Piece) {
					return Piece.Mesh == Mesh.Name && !Piece.Places.IsEmpty();
				}));
			}

			for (const HallLayout::FPiece& Piece : HallLayout::Pieces())
			{
				TestTrue(*Piece.Name, Piece.Mesh == StageAssets::CableMesh || Catalogue.ContainsByPredicate([&Piece](const FPlanMesh& Mesh) {
					return Mesh.Name == Piece.Mesh;
				}));
			}
		});

		It(TEXT("is modelled without an error, every triangle facing the way its normals do"), [this]() {
			ModelAll();
			TestTrue(TEXT("There are meshes"), !Modelled.IsEmpty());

			for (const TPair<FString, FModelled>& Mesh : Modelled)
			{
				TestTrue(FString::Printf(TEXT("%s: %s"), *Mesh.Key, *Mesh.Value.Model->Error().Get(FString())), !Mesh.Value.Model->Error().IsSet());
				TestTrue(FString::Printf(TEXT("%s has triangles"), *Mesh.Key), Mesh.Value.Model->Mesh().TriangleCount() > 0);
				TestEqual(FString::Printf(TEXT("%s's triangles against their normals"), *Mesh.Key), MeshFacts::TrianglesFacingAgainstNormals(Mesh.Value.Model->Mesh()), 0);
			}
		});

		It(TEXT("keeps 2 m off every View's camera wherever the Crane carries it"), [this]() {
			ModelAll();
			constexpr double Unit = StageSpace::CentimetresPerMetre;

			for (int32 Seconds = 0; Seconds < 90; Seconds += 5)
			{
				for (const FVector& Eye : Views::Places(Seconds < 60 ? 0 : 4, Seconds))
				{
					for (const HallLayout::FPiece& Piece : HallLayout::Pieces())
					{
						const FModelled* const Mesh = Modelled.Find(Piece.Mesh);

						if (!Mesh)
						{
							continue;
						}

						for (const FTransform& Place : Piece.Places)
						{
							double DistanceSquared = 0.0;
							const FVector Own = Place.InverseTransformPosition(Eye) * Unit;

							if (Mesh->Model->Mesh().GetBounds(true).DistanceSquared(Own) < FMath::Square(2.0 * Unit) && Mesh->Tree->FindNearestTriangle(Own, DistanceSquared) != INDEX_NONE)
							{
								TestTrue(FString::Printf(TEXT("%s from the camera at %s, %.2f m"), *Piece.Name, *Eye.ToCompactString(), FMath::Sqrt(DistanceSquared) / Unit), DistanceSquared >= FMath::Square(2.0 * Unit));
							}
						}
					}
				}
			}
		});
	});

	Describe(TEXT("The catwalks"), [this]() {
		It(TEXT("let a crew walk from one to another past no rail, and guard it everywhere else and at their ends"), [this]() {
			ModelAll();

			for (const double Height : {0.3, 0.55, 1.08})
			{
				const double Y = HallLayout::CatwalkHeight + Height;

				for (const double Side : {-1.0, 1.0})
				{
					for (const double Z : {-2.0, 22.0, 54.0})
					{
						TestFalse(FString::Printf(TEXT("Across the inner way at z %.0f, %.2f m up"), Z, Height), IsHidden(FVector(Side * 13.4, Y, Z), FVector(Side * 19.4, Y, Z)));
						TestFalse(FString::Printf(TEXT("Along the inner way at z %.0f, %.2f m up"), Z, Height), IsHidden(FVector(Side * 16.4, Y, Z - 3.0), FVector(Side * 16.4, Y, Z + 3.0)));
						TestFalse(FString::Printf(TEXT("Onto the outer way at z %.0f, %.2f m up"), Z, Height), IsHidden(FVector(Side * 31.4, Y, Z), FVector(Side * 34.4, Y, Z)));
						TestFalse(FString::Printf(TEXT("Along the outer way at z %.0f, %.2f m up"), Z, Height), IsHidden(FVector(Side * 34.4, Y, Z - 3.0), FVector(Side * 34.4, Y, Z + 3.0)));
					}
				}
			}

			const double Rail = HallLayout::CatwalkHeight + 0.55;

			for (const double X : {-34.4, -16.4, 16.4, 34.4})
			{
				for (const double Side : {-1.0, 1.0})
				{
					TestTrue(FString::Printf(TEXT("Beside the way at x %.1f"), X), IsHidden(FVector(X, Rail, 10.0), FVector(X + Side, Rail, 10.0)));
				}

				TestTrue(FString::Printf(TEXT("The stage's end of the way at x %.1f"), X), IsHidden(FVector(X, Rail, -17.5), FVector(X, Rail, -18.5)));
				TestTrue(FString::Printf(TEXT("The far end of the way at x %.1f"), X), IsHidden(FVector(X, Rail, 73.5), FVector(X, Rail, 74.5)));
			}

			// To either side of the seam between two pieces.
			for (const double X : {-34.4, 34.4})
			{
				for (const double Z : {21.8, 22.2})
				{
					TestTrue(TEXT("The outer way's far side where one turns off it"), IsHidden(FVector(X, Rail, Z), FVector(X + FMath::Sign(X), Rail, Z)));
				}
			}
		});
	});

	Describe(TEXT("The control room"), [this]() {
		It(TEXT("sees the booth, the stage's corners and the middle of the crowd from its desk, past the last balcony's rail"), [this]() {
			ModelAll();
			TestTrue(TEXT("There is one"), HallLayout::Pieces().ContainsByPredicate([](const HallLayout::FPiece& Piece) {
				return Piece.Mesh == StageAssets::ControlRoomMesh;
			}));

			for (const double Seat : {-6.75, -2.25, 2.25, 6.75})
			{
				const FVector Eye = HallLayout::ControlRoom().TransformPosition(FVector(HallLayout::ControlRoomFront + 1.5, HallLayout::ControlRoomFloor + 1.2, Seat));

				for (const FVector& Point : {FVector(0.0, 3.4, -2.4), FVector(-30.0, 2.0, 4.0), FVector(30.0, 2.0, 4.0), FVector(0.0, 1.7, 40.0)})
				{
					TestFalse(FString::Printf(TEXT("%s hidden from the seat at %.0f"), *Point.ToCompactString(), Seat), IsHidden(Eye, Point));
				}
			}
		});
	});

	Describe(TEXT("The open doors"), [this]() {
		It(TEXT("are holes in their walls with a closed piece of concourse behind: a look through one ends on its back wall"), [this]() {
			ModelAll();
			TestTrue(TEXT("There are open doors"), HallLayout::OpenDoors().Num() > 0);

			for (const FTransform& Door : HallLayout::OpenDoors())
			{
				const FVector Eye = Door.TransformPosition(FVector(-1.0, 1.5, 0.0));
				const double Wall = HallLayout::BalconyWallThickness + HallLayout::ConcourseSize.X;

				for (const FVector2D& Corner : {FVector2D(0.0, 0.0), FVector2D(-0.5, -0.9), FVector2D(0.5, -0.9), FVector2D(-0.5, 0.5), FVector2D(0.5, 0.5)})
				{
					const FVector Opening = Door.TransformPosition(FVector(HallLayout::BalconyWallThickness, 1.5 + Corner.Y, Corner.X));
					TestFalse(FString::Printf(TEXT("The opening hidden at %s"), *Opening.ToCompactString()), IsHidden(Eye, Opening));
				}

				TestFalse(TEXT("The back wall hidden"), IsHidden(Eye, Door.TransformPosition(FVector(Wall - 0.05, 1.5, 0.0))));
				TestTrue(TEXT("What lies behind it hidden"), IsHidden(Eye, Door.TransformPosition(FVector(Wall + 0.5, 1.5, 0.0))));
				TestTrue(TEXT("What lies over it hidden"), IsHidden(Eye, Door.TransformPosition(FVector(Wall - 0.5, HallLayout::ConcourseSize.Y + 0.6, 0.0))));
			}
		});
	});

	Describe(TEXT("The exit signs"), [this]() {
		It(TEXT("over the audience floor's exits show their whole faces from the Floor, the Crane and the Hall, past the stands and the housings, and those beside the stage from the Hall"), [this]() {
			ModelAll();
			// The crane at its lowest: from higher up the balconies hide the signs under them.
			const FCameraPlaces Places = Views::Places(0, 29.5);
			TestTrue(TEXT("There are signs"), HallLayout::ExitSigns().Num() > 0);

			for (const EPerihelionView View : {EPerihelionView::Floor, EPerihelionView::Crane, EPerihelionView::Hall})
			{
				const FVector Eye = Places[static_cast<int32>(View)];

				for (const FTransform& Sign : HallLayout::ExitSigns())
				{
					// The balconies' own are for the people on them, and a sign looked at from behind is another way's.
					const bool bIsOverFloor = Sign.GetTranslation().Y < 5.0;
					const bool bFacesEye = Sign.InverseTransformPosition(Eye).Z > 0.0;
					// The stair towers stand between the audience and the ways off beside the stage, which are the
					// crew's.
					const bool bIsForEye = Sign.GetTranslation().Z > HallLayout::SideDrapeEnd || View == EPerihelionView::Hall;
					const bool bIsSeen = bIsOverFloor && bFacesEye && bIsForEye;

					for (const FVector2D& Corner : bIsSeen ? TArray<FVector2D>{{0.0, 0.0}, {-1.0, -1.0}, {1.0, -1.0}, {-1.0, 1.0}, {1.0, 1.0}} : TArray<FVector2D>())
					{
						const FVector Point = Sign.TransformPosition(FVector(0.49 * VenueLayout::ExitSignWidth * Corner.X, 0.49 * VenueLayout::ExitSignTall * Corner.Y, 0.0));
						TestFalse(FString::Printf(TEXT("The sign at %s hidden from View %d"), *Point.ToCompactString(), static_cast<int32>(View)), IsHidden(Eye, Point));
					}
				}
			}
		});
	});
}

#endif
