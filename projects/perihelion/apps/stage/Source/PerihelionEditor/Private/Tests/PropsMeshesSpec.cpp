#include "Misc/AutomationTest.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"

#include "Props/FixtureMeshes.h"
#include "Props/PropsMeshes.h"
#include "StageAssets.h"
#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FPropsMeshesSpec, "Perihelion.PropsMeshes", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** A model's bounds in the plan's metres. */
static FBox Bounds(const Perihelion::FPlanModel& Model)
{
	const UE::Geometry::FAxisAlignedBox3d Box = Model.Mesh().GetBounds();

	return FBox(Box.Min / Perihelion::StageSpace::CentimetresPerMetre, Box.Max / Perihelion::StageSpace::CentimetresPerMetre);
}

/** The mean normal of a model's triangles of a material id. */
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

END_DEFINE_SPEC(FPropsMeshesSpec)

void FPropsMeshesSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The moving head"), [this]() {
		It(TEXT("stands the base's feet 55.55 cm below the pivot and keeps it centred under it"), [this]() {
			const FBox Box = Bounds(FixtureMeshes::Base());
			TestEqual(TEXT("The feet's depth"), Box.Min.Y, -FixtureMeshes::FootDepth, 0.001);
			TestEqual(TEXT("Centred across"), Box.GetCenter().X, 0.0, 0.001);
			TestEqual(TEXT("Centred in depth"), Box.GetCenter().Z, 0.0, 0.001);
			TestTrue(TEXT("Wholly below the pivot"), Box.Max.Y < -0.3);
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

		It(TEXT("turns the barrel's surface outward"), [this]() {
			// The barrel's area facing away from the axis, less the area facing it (its inner lip): outward wins by far on a barrel built right.
			const FPlanModel Head = FixtureMeshes::Head();
			const UE::Geometry::FDynamicMesh3& Mesh = Head.Mesh();
			double Outward = 0.0;

			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				if (Mesh.Attributes()->GetMaterialID()->GetValue(Triangle) == FinishMaterialId(EFinish::CoatedBody))
				{
					const FVector3d Centre = Mesh.GetTriCentroid(Triangle);
					Outward += FVector3d::DotProduct(FVector3d(Centre.X, Centre.Y, 0.0).GetSafeNormal(), Mesh.GetTriNormal(Triangle)) * Mesh.GetTriArea(Triangle);
				}
			}

			TestTrue(FString::Printf(TEXT("The coated area facing out, net %f"), Outward), Outward > 0.0);
		});

		It(TEXT("lathes the barrel with at least 256 segments"), [this]() {
			TestTrue(TEXT("The barrel's segments"), FixtureMeshes::BarrelSegments >= 256);
		});

		It(TEXT("models every part finer than the design reference's 16052, 15340 and 65704 triangles"), [this]() {
			const int32 Base = FixtureMeshes::Base().Mesh().TriangleCount();
			const int32 Yoke = FixtureMeshes::Yoke().Mesh().TriangleCount();
			const int32 Head = FixtureMeshes::Head().Mesh().TriangleCount();

			TestTrue(FString::Printf(TEXT("The base's %d"), Base), Base > 16052);
			TestTrue(FString::Printf(TEXT("The yoke's %d"), Yoke), Yoke > 15340);
			TestTrue(FString::Printf(TEXT("The head's %d"), Head), Head > 65704);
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
					 StageAssets::LaserProjectorMesh, StageAssets::Co2NozzleMesh, StageAssets::PyroJetMesh, StageAssets::SoloSetMesh, StageAssets::SoloDeckMesh, StageAssets::PropsRiggingMesh})
			{
				TestTrue(FString::Printf(TEXT("%s written"), Name), Names.Contains(Name));
			}
		});

		It(TEXT("renders every mesh with Nanite but the riser's edge lights and the solo set's deck"), [this]() {
			const TSet<FString> NotNanite = {StageAssets::RiserEdgeLightsMesh, StageAssets::SoloDeckMesh};

			for (const FPlanMesh& Mesh : PropsMeshes::Catalogue())
			{
				TestEqual(FString::Printf(TEXT("%s is Nanite"), *Mesh.Name), Mesh.Settings.bIsNanite, !NotNanite.Contains(Mesh.Name));
			}
		});

		It(TEXT("keeps every triangle of the meshes with rods, cables and bars"), [this]() {
			const TSet<FString> Thin = {StageAssets::FixtureClampMesh, StageAssets::FrontOfStageMesh, StageAssets::BoothMesh, StageAssets::BarricadeMesh, StageAssets::ApronLeadMesh, StageAssets::PropsRiggingMesh};

			for (const FPlanMesh& Mesh : PropsMeshes::Catalogue())
			{
				TestEqual(FString::Printf(TEXT("%s keeps every triangle"), *Mesh.Name), Mesh.Settings.bKeepsEveryTriangle, Thin.Contains(Mesh.Name));
			}
		});
	});
}

#endif
