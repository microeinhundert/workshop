#include "Misc/AutomationTest.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "DynamicMeshToMeshDescription.h"
#include "GeometryScript/MeshPrimitiveFunctions.h"
#include "StaticMeshAttributes.h"
#include "UDynamicMesh.h"
#include "UObject/Package.h"

#include "Perihelion/Private/Props/PropsAssets.h"
#include "Props/FixtureMeshes.h"
#include "Props/PropsMeshAsset.h"
#include "Props/PropsMeshes.h"
#include "StageAssets.h"
#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FPropsMeshesSpec, "Perihelion.PropsMeshes", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** A millimetre in the model's unit, centimetres. */
static constexpr double Millimetre = 0.1;

/** A model's bounds in the plan's metres. */
static FBox Bounds(const Perihelion::FPropsModel& Model)
{
	FBox Box(ForceInit);
	Model.Mesh().ProcessMesh([&Box](const UE::Geometry::FDynamicMesh3& Mesh) {
		for (const int32 Vertex : Mesh.VertexIndicesItr())
		{
			Box += Mesh.GetVertex(Vertex) / Perihelion::StageSpace::CentimetresPerMetre;
		}
	});
	return Box;
}

/** The mean normal of a model's triangles of a material id. */
static FVector MeanNormal(const Perihelion::FPropsModel& Model, const int32 Material)
{
	FVector Sum = FVector::ZeroVector;
	Model.Mesh().ProcessMesh([&Sum, Material](const UE::Geometry::FDynamicMesh3& Mesh) {
		for (const int32 Triangle : Mesh.TriangleIndicesItr())
		{
			if (Mesh.Attributes()->GetMaterialID()->GetValue(Triangle) == Material)
			{
				Sum += Mesh.GetTriNormal(Triangle) * Mesh.GetTriArea(Triangle);
			}
		}
	});
	return Sum.GetSafeNormal();
}

/** How a mesh description's triangles wind against its normals: the sum over its triangles of their winding's cross product along the normal at their first corner. */
static double Winding(const FMeshDescription& Description)
{
	const FStaticMeshConstAttributes Attributes(Description);
	const TVertexAttributesConstRef<FVector3f> Positions = Attributes.GetVertexPositions();
	const TVertexInstanceAttributesConstRef<FVector3f> Normals = Attributes.GetVertexInstanceNormals();
	double Sum = 0.0;

	for (const FTriangleID Triangle : Description.Triangles().GetElementIDs())
	{
		const TArrayView<const FVertexInstanceID> Corners = Description.GetTriangleVertexInstances(Triangle);
		const FVector3f A = Positions[Description.GetVertexInstanceVertex(Corners[0])];
		const FVector3f B = Positions[Description.GetVertexInstanceVertex(Corners[1])];
		const FVector3f C = Positions[Description.GetVertexInstanceVertex(Corners[2])];
		Sum += FVector3f::DotProduct(FVector3f::CrossProduct(B - A, C - A), Normals[Corners[0]]);
	}

	return Sum;
}

END_DEFINE_SPEC(FPropsMeshesSpec)

void FPropsMeshesSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The carry into a static mesh"), [this]() {
		It(TEXT("puts a plan position where StageSpace puts it"), [this]() {
			FPropsModel Model;
			Model.Block(FVector(1.0, 2.0, 3.0), FVector(0.1, 0.1, 0.1), 0.0, FinishId(EFinish::Brass));
			const FMeshDescription Description = PropsMeshAsset::ToMeshDescription(Model.Mesh(), MeshAssetWriter::FinishSlots());
			const FBox Box = Description.ComputeBoundingBox();
			TestTrue(FString::Printf(TEXT("The block's centre %s"), *Box.GetCenter().ToString()), Box.GetCenter().Equals(StageSpace::Position(FVector(1.0, 2.0, 3.0)), Millimetre));
		});

		It(TEXT("names one polygon group per finish the model uses, after the finish's slot"), [this]() {
			FPropsModel Model;
			Model.Block(FVector::ZeroVector, FVector(0.1, 0.1, 0.1), 0.0, FinishId(EFinish::Brass));
			Model.Block(FVector(1.0, 0.0, 0.0), FVector(0.1, 0.1, 0.1), 0.0, FinishId(EFinish::LensGlass));
			const FMeshDescription Description = PropsMeshAsset::ToMeshDescription(Model.Mesh(), MeshAssetWriter::FinishSlots());
			const TPolygonGroupAttributesConstRef<FName> SlotNames = FStaticMeshConstAttributes(Description).GetPolygonGroupMaterialSlotNames();
			TSet<FName> Names;

			for (const FPolygonGroupID Group : Description.PolygonGroups().GetElementIDs())
			{
				Names.Add(SlotNames[Group]);
			}

			TestEqual(TEXT("Groups"), Description.PolygonGroups().Num(), 2);
			TestTrue(TEXT("A Brass group"), Names.Contains(FName(FinishName(EFinish::Brass))));
			TestTrue(TEXT("A LensGlass group"), Names.Contains(FName(FinishName(EFinish::LensGlass))));
		});

		It(TEXT("keeps the finish of a turned piece"), [this]() {
			FPropsModel Model;
			Model.Drum(FVector::ZeroVector, FVector::YAxisVector, 0.1, 0.02, 0.003, FinishId(EFinish::Brass));
			const FMeshDescription Description = PropsMeshAsset::ToMeshDescription(Model.Mesh(), MeshAssetWriter::FinishSlots());
			const TPolygonGroupAttributesConstRef<FName> SlotNames = FStaticMeshConstAttributes(Description).GetPolygonGroupMaterialSlotNames();
			TestEqual(TEXT("Groups"), Description.PolygonGroups().Num(), 1);

			for (const FPolygonGroupID Group : Description.PolygonGroups().GetElementIDs())
			{
				TestEqual(TEXT("The drum's slot"), SlotNames[Group], FName(FinishName(EFinish::Brass)));
			}
		});

		It(TEXT("winds the carried triangles as the engine winds its own"), [this]() {
			FPropsModel Model;
			Model.Block(FVector::ZeroVector, FVector(1.0, 1.0, 1.0), 0.0, 0);
			const double Carried = Winding(PropsMeshAsset::ToMeshDescription(Model.Mesh(), MeshAssetWriter::FinishSlots()));

			UDynamicMesh* const EngineBox = NewObject<UDynamicMesh>(GetTransientPackage());
			UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendBox(EngineBox, FGeometryScriptPrimitiveOptions(), FTransform::Identity, 100.0f, 100.0f, 100.0f);
			FMeshDescription Engine;
			FStaticMeshAttributes(Engine).Register();
			EngineBox->ProcessMesh([&Engine](const UE::Geometry::FDynamicMesh3& Mesh) {
				FDynamicMeshToMeshDescription().Convert(&Mesh, Engine);
			});

			TestTrue(FString::Printf(TEXT("Carried %f and the engine's %f wind alike"), Carried, Winding(Engine)), Carried * Winding(Engine) > 0.0);
		});
	});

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
			const FVector Lens = MeanNormal(FixtureMeshes::Head(), FinishId(EFinish::LensGlass));
			TestTrue(FString::Printf(TEXT("The lens faces %s"), *Lens.ToString()), Lens.Z > 0.9);
		});

		It(TEXT("turns the barrel's surface outward"), [this]() {
			// The barrel's area facing away from the axis, less the area facing it (its inner lip): outward wins by far on a barrel built right.
			double Outward = 0.0;
			FixtureMeshes::Head().Mesh().ProcessMesh([&Outward](const UE::Geometry::FDynamicMesh3& Mesh) {
				for (const int32 Triangle : Mesh.TriangleIndicesItr())
				{
					if (Mesh.Attributes()->GetMaterialID()->GetValue(Triangle) == FinishId(EFinish::CoatedBody))
					{
						const FVector3d Centre = Mesh.GetTriCentroid(Triangle);
						Outward += FVector3d::DotProduct(FVector3d(Centre.X, Centre.Y, 0.0).GetSafeNormal(), Mesh.GetTriNormal(Triangle)) * Mesh.GetTriArea(Triangle);
					}
				}
			});
			TestTrue(FString::Printf(TEXT("The coated area facing out, net %f"), Outward), Outward > 0.0);
		});

		It(TEXT("lathes the barrel with at least 256 segments"), [this]() {
			TestTrue(TEXT("The barrel's segments"), FixtureMeshes::BarrelSegments >= 256);
		});

		It(TEXT("models every part finer than the design reference's 16052, 15340 and 65704 triangles"), [this]() {
			TestTrue(FString::Printf(TEXT("The base's %d"), FixtureMeshes::Base().Mesh().GetTriangleCount()), FixtureMeshes::Base().Mesh().GetTriangleCount() > 16052);
			TestTrue(FString::Printf(TEXT("The yoke's %d"), FixtureMeshes::Yoke().Mesh().GetTriangleCount()), FixtureMeshes::Yoke().Mesh().GetTriangleCount() > 15340);
			TestTrue(FString::Printf(TEXT("The head's %d"), FixtureMeshes::Head().Mesh().GetTriangleCount()), FixtureMeshes::Head().Mesh().GetTriangleCount() > 65704);
		});
	});

	Describe(TEXT("The catalogue"), [this]() {
		It(TEXT("names each mesh once and writes every prop StageAssets names"), [this]() {
			TSet<FString> Names;

			for (const PropsMeshes::FPropsMesh& Mesh : PropsMeshes::Catalogue())
			{
				TestFalse(FString::Printf(TEXT("%s named twice"), *Mesh.Name), Names.Contains(Mesh.Name));
				Names.Add(Mesh.Name);
			}

			for (const TCHAR* const Name : {StageAssets::FixtureBaseMesh, StageAssets::FixtureForkMesh, StageAssets::FixtureBodyMesh, StageAssets::FixtureClampMesh, StageAssets::FrontOfStageMesh, StageAssets::BoothMesh, StageAssets::LaserProjectorMesh,
					 StageAssets::Co2NozzleMesh, StageAssets::PyroJetMesh, StageAssets::SoloSetMesh})
			{
				TestTrue(FString::Printf(TEXT("%s written"), Name), Names.Contains(Name));
			}
		});

		It(TEXT("renders every mesh with Nanite but the solo set's deck"), [this]() {
			for (const PropsMeshes::FPropsMesh& Mesh : PropsMeshes::Catalogue())
			{
				TestEqual(FString::Printf(TEXT("%s is Nanite"), *Mesh.Name), Mesh.Settings.bIsNanite, Mesh.Name != PropsAssets::SoloDeckMesh);
			}
		});

		It(TEXT("keeps every triangle of the meshes with rods, cables and bars"), [this]() {
			const TSet<FString> Thin = {StageAssets::FixtureClampMesh, StageAssets::FrontOfStageMesh, StageAssets::BoothMesh, PropsAssets::BarricadeMesh, PropsAssets::ApronLeadMesh, PropsAssets::RiggingMesh};

			for (const PropsMeshes::FPropsMesh& Mesh : PropsMeshes::Catalogue())
			{
				TestEqual(FString::Printf(TEXT("%s keeps every triangle"), *Mesh.Name), Mesh.Settings.bKeepsEveryTriangle, Thin.Contains(Mesh.Name));
			}
		});
	});
}

#endif
