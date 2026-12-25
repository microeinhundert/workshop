#include "Misc/AutomationTest.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAABBTree3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "DynamicSubmesh3.h"
#include "Selections/MeshConnectedComponents.h"
#include "Spatial/FastWinding.h"

#include "Props/DeviceMeshes.h"
#include "Props/FixtureMeshes.h"
#include "Props/FrontOfStageMeshes.h"
#include "Props/MountMeshes.h"
#include "Props/PropsMeshes.h"
#include "Props/SmokeMachineMeshes.h"
#include "PropsLayout.h"
#include "RigLights.h"
#include "SmokeMachines.h"
#include "StageAssets.h"
#include "StageSpace.h"
#include "Tests/MeshFacts.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The props' meshes against the design sheet: the moving head's parts around its pivot, the pyro jet on the deck, the
 * upper lasers' couplers on their hang bar, and the catalogue the `Props` step writes.
 */
BEGIN_DEFINE_SPEC(FPropsMeshesSpec, "Perihelion.PropsMeshes", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A model's bounds in the plan's metres.
 */
static FBox Bounds(const Perihelion::FPlanModel& Model)
{
	const UE::Geometry::FAxisAlignedBox3d Box = Model.Mesh().GetBounds();

	return FBox(Box.Min / Perihelion::StageSpace::CentimetresPerMetre, Box.Max / Perihelion::StageSpace::CentimetresPerMetre);
}

/**
 * The mean normal of a model's triangles of a material id.
 */
static FVector MeanNormal(const Perihelion::FPlanModel& Model, const int32 Material)
{
	const UE::Geometry::FDynamicMesh3& Mesh = Model.Mesh();
	FVector Sum = FVector::ZeroVector;

	for (const int32 Triangle : Mesh.TriangleIndicesItr())
	{
		if (Mesh.Attributes()->GetMaterialID()->GetValue(Triangle) == Material)
		{
			Sum += Mesh.GetTriNormal(Triangle) * Mesh.GetTriArea(Triangle);
		}
	}

	return Sum.GetSafeNormal();
}

/**
 * The bounds of a model's triangles of a material id, in the plan's metres.
 */
static FBox BoundsOf(const Perihelion::FPlanModel& Model, const int32 Material)
{
	const UE::Geometry::FDynamicMesh3& Mesh = Model.Mesh();
	FBox Box(ForceInit);

	for (const int32 Triangle : Mesh.TriangleIndicesItr())
	{
		if (Mesh.Attributes()->GetMaterialID()->GetValue(Triangle) == Material)
		{
			const UE::Geometry::FAxisAlignedBox3d Corners = Mesh.GetTriBounds(Triangle);
			Box += FBox(Corners.Min / Perihelion::StageSpace::CentimetresPerMetre, Corners.Max / Perihelion::StageSpace::CentimetresPerMetre);
		}
	}

	return Box;
}

/**
 * The middle of a smoke machine's mouth, in the plan's metres with the machine at its origin: the middle of what of its
 * mesh lies furthest out the way it blows, near where its smoke begins.
 */
static FVector MouthOf(const Perihelion::FPlanModel& Model, const Perihelion::SmokeMachines::FMachine& Machine)
{
	const Perihelion::SmokeMachines::FPersonality& Personality = Perihelion::SmokeMachines::PersonalityOf(Machine.Kind);
	const double Elevation = FMath::DegreesToRadians(Personality.ElevationDegrees);
	const FVector Way = FMath::Cos(Elevation) * Machine.Ahead() + FMath::Sin(Elevation) * FVector::YAxisVector;
	const FVector Reach = 0.15 * Way;
	TArray<FVector> Near;
	double Furthest = -UE_DOUBLE_BIG_NUMBER;

	for (const int32 Vertex : Model.Mesh().VertexIndicesItr())
	{
		const FVector Point = Model.Mesh().GetVertex(Vertex) / Perihelion::StageSpace::CentimetresPerMetre;

		if (FMath::PointDistToSegment(Point, Machine.Outlet() - Reach, Machine.Outlet() + Reach) < Personality.OutletDiameterMetres / 2.0 + 0.05)
		{
			Near.Add(Point);
			Furthest = FMath::Max(Furthest, Point | Way);
		}
	}

	FBox Mouth(ForceInit);

	for (const FVector& Point : Near)
	{
		if ((Point | Way) > Furthest - 0.004)
		{
			Mouth += Point;
		}
	}

	return Mouth.GetCenter();
}

/**
 * The pieces a model's mesh falls into where no triangle of one shares an edge with another's, centimetres.
 */
static TArray<UE::Geometry::FDynamicMesh3> PiecesOf(const Perihelion::FPlanModel& Model)
{
	UE::Geometry::FMeshConnectedComponents Components(&Model.Mesh());
	Components.FindConnectedTriangles();
	TArray<UE::Geometry::FDynamicMesh3> Pieces;

	for (const UE::Geometry::FMeshConnectedComponents::FComponent& Component : Components)
	{
		const UE::Geometry::FDynamicSubmesh3 Piece(&Model.Mesh(), Component.Indices, static_cast<int32>(UE::Geometry::EMeshComponents::None), false);
		Pieces.Add(Piece.GetSubmesh());
	}

	return Pieces;
}

/**
 * Whether a piece has an end of a tube of a radius at a point of the plan (metres): vertices round it at that radius,
 * on every side of it.
 */
static bool HasEndAt(const UE::Geometry::FDynamicMesh3& Piece, const FVector& Point, const double Radius)
{
	const FVector3d Centre = Point * Perihelion::StageSpace::CentimetresPerMetre;
	const double Reach = Radius * Perihelion::StageSpace::CentimetresPerMetre + 0.05;
	FBox Round(ForceInit);

	for (const int32 Vertex : Piece.VertexIndicesItr())
	{
		if (FVector3d::Distance(Piece.GetVertex(Vertex), Centre) < Reach)
		{
			Round += Piece.GetVertex(Vertex);
		}
	}

	return Round.IsValid != 0 && Round.GetSize().X > 1.8 * Radius * Perihelion::StageSpace::CentimetresPerMetre && FVector::Distance(Round.GetCenter(), Centre) < 0.3;
}

/**
 * Whether a tube has the middle of a flat end within a millimetre of a point of the plan (metres).
 */
static bool ReachesTo(const UE::Geometry::FDynamicMesh3& Piece, const FVector& Point)
{
	for (const int32 Vertex : Piece.VertexIndicesItr())
	{
		if (FVector3d::Distance(Piece.GetVertex(Vertex), Point * Perihelion::StageSpace::CentimetresPerMetre) < 0.1)
		{
			return true;
		}
	}

	return false;
}

/**
 * Whether a point of the plan (metres) lies inside a closed piece.
 */
static bool IsInside(const UE::Geometry::FDynamicMesh3& Piece, const FVector& Point)
{
	UE::Geometry::FDynamicMeshAABBTree3 Tree(&Piece);
	const UE::Geometry::TFastWindingTree<UE::Geometry::FDynamicMesh3> Winding(&Tree);

	return FMath::Abs(Winding.FastWindingNumber(Point * Perihelion::StageSpace::CentimetresPerMetre)) > 0.5;
}

END_DEFINE_SPEC(FPropsMeshesSpec)

void FPropsMeshesSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The moving head"), [this]() {
		It(TEXT("stands the base's feet 55.55 cm below the pivot and keeps it centred under it"), [this]() {
			const FBox Box = Bounds(FixtureMeshes::Base());
			TestEqual(TEXT("The feet's depth"), Box.Min.Y, -0.5555, 0.001);
			TestEqual(TEXT("Centred across"), Box.GetCenter().X, 0.0, 0.001);
			TestEqual(TEXT("Centred in depth"), Box.GetCenter().Z, 0.0, 0.001);
			TestTrue(TEXT("Wholly below the pivot"), Box.Max.Y < -0.3);
		});

		It(TEXT("stands the base's feet on its pad's top"), [this]() {
			const double Feet = Bounds(FixtureMeshes::Base()).Min.Y;
			const double PadTop = Bounds(FixtureMeshes::BasePad()).Max.Y - PropsLayout::PadDrop;

			TestEqual(TEXT("The feet's height above the pad's top, metres"), Feet - PadTop, 0.0, 0.0005);
		});

		It(TEXT("builds the yoke symmetric about the pan axis, its arms reaching above the tilt axis"), [this]() {
			const FBox Box = Bounds(FixtureMeshes::Yoke());
			TestEqual(TEXT("Centred across"), Box.GetCenter().X, 0.0, 0.001);
			TestEqual(TEXT("The bridge's underside"), Box.Min.Y, -0.3365, 0.002);
			TestTrue(FString::Printf(TEXT("The arms' top %f"), Box.Max.Y), Box.Max.Y > 0.1 && Box.Max.Y < 0.15);
		});

		It(TEXT("builds the head 60 cm long and 41 cm across, its tilt axis through its middle"), [this]() {
			const FBox Box = Bounds(FixtureMeshes::Head());
			TestEqual(TEXT("Its length"), Box.GetSize().Z, FixtureMeshes::HeadLength, 0.01);
			TestEqual(TEXT("Its height"), Box.GetSize().Y, FixtureMeshes::HeadDiameter, 0.005);
			TestEqual(TEXT("Centred on the tilt axis, vertically"), Box.GetCenter().Y, 0.0, 0.001);
			TestEqual(TEXT("Centred across"), Box.GetCenter().X, 0.0, 0.001);
		});

		It(TEXT("turns the lens's glass toward +z, the beam's way at pan 0 and tilt 0"), [this]() {
			const FVector Lens = MeanNormal(FixtureMeshes::Head(), FinishMaterialId(EFinish::LensGlass));
			TestTrue(FString::Printf(TEXT("The lens faces %s"), *Lens.ToString()), Lens.Z > 0.9);
		});

		It(TEXT("sets a front lens of its class's diameter back behind the head's lip, where its light is drawn"), [this]() {
			const FPlanModel Head = FixtureMeshes::Head();
			const FBox Lens = BoundsOf(Head, FinishMaterialId(EFinish::LensGlass));

			// The FORTE's front lens is 180 mm across; a few millimetres of glass sit under the ring that holds it.
			TestEqual(TEXT("The glass's diameter"), Lens.GetSize().X, 0.186, 0.004);
			TestTrue(FString::Printf(TEXT("The glass's front %.3f m from the pivot, the lip's %.3f"), Lens.Max.Z, Bounds(Head).Max.Z), Lens.Max.Z < Bounds(Head).Max.Z - 0.025);
			TestTrue(TEXT("The light leaves just before the glass, so the head never stands in it"), Lens.Max.Z < RigLights::LensDistance && Lens.Max.Z > RigLights::LensDistance - 0.005);
		});

		It(TEXT("faces every triangle of each part the way its normals do"), [this]() {
			TestEqual(TEXT("The base"), MeshFacts::TrianglesFacingAgainstNormals(FixtureMeshes::Base().Mesh()), 0);
			TestEqual(TEXT("The yoke"), MeshFacts::TrianglesFacingAgainstNormals(FixtureMeshes::Yoke().Mesh()), 0);
			TestEqual(TEXT("The head"), MeshFacts::TrianglesFacingAgainstNormals(FixtureMeshes::Head().Mesh()), 0);
		});
	});

	Describe(TEXT("The pyro jet"), [this]() {
		It(TEXT("stands its body and its side rails on the deck, which its centre is half its height above"), [this]() {
			const FBox Box = Bounds(DeviceMeshes::PyroJet());
			TestEqual(TEXT("The foot"), Box.Min.Y, -PropsLayout::PyroJetHeight / 2.0, 0.0005);
		});
	});

	Describe(TEXT("The smoke machines"), [this]() {
		It(TEXT("let their smoke out of the middle of their nozzles' mouths"), [this]() {
			using SmokeMachines::EKind;

			for (const auto& [Kind, Model, Name] : {TTuple<EKind, FPlanModel, const TCHAR*>(EKind::VerticalFogger, SmokeMachineMeshes::VerticalFogger(), TEXT("The vertical fogger")),
					 TTuple<EKind, FPlanModel, const TCHAR*>(EKind::FanGenerator, SmokeMachineMeshes::FanGenerator(), TEXT("The fan generator")),
					 TTuple<EKind, FPlanModel, const TCHAR*>(EKind::FogMachine, SmokeMachineMeshes::FogMachine(), TEXT("The fog machine"))})
			{
				const SmokeMachines::FMachine Machine = {.Kind = Kind};
				const FVector Off = MouthOf(Model, Machine) - Machine.Outlet();
				TestTrue(FString::Printf(TEXT("%s's mouth is %.1f cm from where its smoke begins"), Name, 100.0 * Off.Size()), Off.Size() < 0.02);
			}
		});
	});

	Describe(TEXT("The upper laser projectors"), [this]() {
		It(TEXT("hang from the front hang bar's bottom chords by a coupler near each corner of their base plates"), [this]() {
			const FPlanModel Rigging = MountMeshes::Rigging();
			const VenueLayout::FHangBar& Bar = VenueLayout::HangBars().Last();
			TestEqual(TEXT("The front bar's height"), Bar.Height, 20.64, 0.001);
			TestEqual(TEXT("The front bar's depth"), Bar.Z, 1.6, 0.001);

			for (const double Side : {-1.0, 1.0})
			{
				for (const double Across : {-1.0, 1.0})
				{
					for (const double Chord : {-1.0, 1.0})
					{
						// A chord is 72 mm across, so a coupler round it lies between 3.6 and 5.5 cm from its middle.
						const FVector OnChord(15.0 * Side + 0.25 * Across, 20.38, 1.6 + 0.28 * Chord);
						const FVector Along(0.03, 0.0, 0.0);
						TestTrue(FString::Printf(TEXT("A coupler at %s"), *OnChord.ToString()), MeshFacts::VerticesNearLine(Rigging, OnChord - Along, OnChord + Along, 0.055) > 0);
					}
				}
			}
		});
	});

	Describe(TEXT("The booth's stairs"), [this]() {
		It(TEXT("have four handrails of one unbroken tube each, from its foot on the lowest tread to its foot on the landing"), [this]() {
			const FPlanModel Model = FrontOfStageMeshes::FrontOfStage();
			const TArray<UE::Geometry::FDynamicMesh3> Pieces = PiecesOf(Model);

			for (const int32 Side : {-1, 1})
			{
				for (const bool bIsInner : {true, false})
				{
					const FString Name = FString::Printf(TEXT("The %s rail of the stair of side %d"), bIsInner ? TEXT("inner") : TEXT("outer"), Side);
					const PropsLayout::FStairHandrail Handrail = PropsLayout::StairHandrail(Side, bIsInner);
					const FVector Origin = PropsLayout::Stair(Side);
					const FVector First = Origin + Handrail.Rail[0];
					const FVector Last = Origin + Handrail.Rail.Last();
					int32 Unbroken = 0;

					for (const UE::Geometry::FDynamicMesh3& Piece : Pieces)
					{
						if (!HasEndAt(Piece, First, PropsLayout::StairRailRadius) || !HasEndAt(Piece, Last, PropsLayout::StairRailRadius))
						{
							continue;
						}

						++Unbroken;

						for (const PropsLayout::FStairPost& Post : Handrail.Posts)
						{
							const FString At = FString::Printf(TEXT("%s: the post at z %.2f"), *Name, Post.Top.Z);
							TestTrue(At + TEXT(" ends inside the rail"), IsInside(Piece, Origin + Post.Top));
							TestTrue(At + TEXT(" is one tube from its foot to there"), Pieces.ContainsByPredicate([&Post, &Origin](const UE::Geometry::FDynamicMesh3& Other) {
								return HasEndAt(Other, Origin + Post.Foot, PropsLayout::StairPostRadius) && HasEndAt(Other, Origin + Post.Top, PropsLayout::StairPostRadius);
							}));
						}

						const bool bHasKneeRail = Pieces.ContainsByPredicate([&Handrail, &Origin](const UE::Geometry::FDynamicMesh3& Other) {
							return !Handrail.KneeRail.IsEmpty() && ReachesTo(Other, Origin + Handrail.KneeRail[0]) && ReachesTo(Other, Origin + Handrail.KneeRail.Last());
						});
						TestTrue(Name + TEXT(": the knee rail is one tube from leg to leg"), bHasKneeRail);

						for (const FVector& Corner : Handrail.KneeRail)
						{
							const bool bIsEnd = Corner == Handrail.KneeRail[0] || Corner == Handrail.KneeRail.Last();
							TestEqual(FString::Printf(TEXT("%s: the knee rail at z %.2f lies inside the leg"), *Name, Corner.Z), IsInside(Piece, Origin + Corner), bIsEnd);
						}
					}

					TestEqual(Name + TEXT(": tubes that run from its first foot to its last"), Unbroken, 1);
				}
			}
		});
	});

	Describe(TEXT("The catalogue"), [this]() {
		It(TEXT("names each mesh once and writes every prop StageAssets names"), [this]() {
			TSet<FString> Names;

			for (const FPlanMesh& Mesh : PropsMeshes::Catalogue())
			{
				TestFalse(FString::Printf(TEXT("%s named twice"), *Mesh.Name), Names.Contains(Mesh.Name));
				Names.Add(Mesh.Name);
			}

			for (const TCHAR* const Name : {StageAssets::FixtureBaseMesh, StageAssets::FixtureForkMesh, StageAssets::FixtureBodyMesh, StageAssets::FixtureClampMesh, StageAssets::FixtureBasePadMesh, StageAssets::FrontOfStageMesh, StageAssets::BoothMesh,
					 StageAssets::LaserProjectorMesh, StageAssets::Co2NozzleMesh, StageAssets::PyroJetMesh, StageAssets::PropsRiggingMesh})
			{
				TestTrue(FString::Printf(TEXT("%s written"), Name), Names.Contains(Name));
			}
		});

		It(TEXT("renders every mesh with Nanite but the riser's edge lights and the faces of the strobes and the pixel tubes, which glow"), [this]() {
			const TSet<FString> Glowing = {StageAssets::RiserEdgeLightsMesh, StageAssets::StrobeFaceMesh, StageAssets::PixelTubeFaceMesh};

			for (const FPlanMesh& Mesh : PropsMeshes::Catalogue())
			{
				TestEqual(FString::Printf(TEXT("%s is Nanite"), *Mesh.Name), Mesh.Settings.bIsNanite, !Glowing.Contains(Mesh.Name));
			}
		});

		It(TEXT("keeps every triangle of the lattices of rods, cables and bars, and lets the bodies' fallbacks be reduced"), [this]() {
			const TSet<FString> Thin = {StageAssets::FixtureClampMesh, StageAssets::StrobeMesh, StageAssets::PixelTubeMesh, StageAssets::BarricadeMesh, StageAssets::ApronLeadMesh, StageAssets::PropsRiggingMesh};

			for (const FPlanMesh& Mesh : PropsMeshes::Catalogue())
			{
				TestEqual(FString::Printf(TEXT("%s keeps every triangle"), *Mesh.Name), Mesh.Settings.bKeepsEveryTriangle, Thin.Contains(Mesh.Name));
			}
		});
	});
}

#endif
