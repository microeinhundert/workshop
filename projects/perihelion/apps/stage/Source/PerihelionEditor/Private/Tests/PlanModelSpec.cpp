#include "Misc/AutomationTest.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "DynamicMeshToMeshDescription.h"
#include "GeometryScript/MeshPrimitiveFunctions.h"
#include "StaticMeshAttributes.h"
#include "UDynamicMesh.h"
#include "UObject/Package.h"

#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/PlanModel.h"
#include "StageAssets.h"
#include "StageSpace.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FPlanModelSpec, "Perihelion.PlanModel", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** A millimetre in Unreal's centimetres. */
static constexpr double Millimetre = 0.1;

/** A mesh's bounds. */
static FBox Bounds(const UE::Geometry::FDynamicMesh3& Mesh)
{
	const UE::Geometry::FAxisAlignedBox3d Box = Mesh.GetBounds();

	return FBox(Box.Min, Box.Max);
}

/** The material ids a mesh's triangles carry, each once. */
static TSet<int32> MaterialIds(const UE::Geometry::FDynamicMesh3& Mesh)
{
	TSet<int32> Ids;

	for (const int32 Triangle : Mesh.TriangleIndicesItr())
	{
		Ids.Add(Mesh.Attributes()->GetMaterialID()->GetValue(Triangle));
	}

	return Ids;
}

/** The range of a mesh's first texture coordinates. */
static FBox2D UvRange(const UE::Geometry::FDynamicMesh3& Mesh)
{
	const UE::Geometry::FDynamicMeshUVOverlay* const Uvs = Mesh.Attributes()->PrimaryUV();
	FBox2D Range(ForceInit);

	for (const int32 Triangle : Mesh.TriangleIndicesItr())
	{
		const UE::Geometry::FIndex3i Elements = Uvs->GetTriangle(Triangle);

		for (int32 Corner = 0; Corner < 3; ++Corner)
		{
			const FVector2f Uv = Uvs->GetElement(Elements[Corner]);
			Range += FVector2D(Uv.X, Uv.Y);
		}
	}

	return Range;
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

/** How many triangles face against their own corners' normals. */
static int32 TrianglesFacingAgainstNormals(const UE::Geometry::FDynamicMesh3& Mesh)
{
	const UE::Geometry::FDynamicMeshNormalOverlay* const Normals = Mesh.Attributes()->PrimaryNormals();
	int32 Against = 0;

	for (const int32 Triangle : Mesh.TriangleIndicesItr())
	{
		const UE::Geometry::FIndex3i Corners = Normals->GetTriangle(Triangle);
		const FVector3d Normal = FVector3d(Normals->GetElement(Corners.A) + Normals->GetElement(Corners.B) + Normals->GetElement(Corners.C));

		Against += Mesh.GetTriNormal(Triangle).Dot(Normal) <= 0.0 ? 1 : 0;
	}

	return Against;
}

END_DEFINE_SPEC(FPlanModelSpec)

void FPlanModelSpec::Define()
{
	using namespace Perihelion;

	const TArray<FMeshSlot> Finishes = MeshAssetWriter::FinishSlots();

	Describe(TEXT("The carry into Unreal's world"), [this, Finishes]() {
		It(TEXT("puts a block of the plan where StageSpace puts its corners"), [this, Finishes]() {
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Block(FVector(1.0, 2.0, 3.0), FVector(1.0, 2.0, 4.0), 0.0, FinishMaterialId(EFinish::Matte));

			const FBox Actual = Bounds(Model.InWorld(Finishes));
			const FBox Expected(TArray<FVector>{StageSpace::Position(FVector(0.5, 1.0, 1.0)), StageSpace::Position(FVector(1.5, 3.0, 5.0))});

			TestEqual(TEXT("Min"), Actual.Min, Expected.Min, Millimetre);
			TestEqual(TEXT("Max"), Actual.Max, Expected.Max, Millimetre);
		});

		It(TEXT("keeps every triangle facing the way its normals do"), [this, Finishes]() {
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Block(FVector::ZeroVector, FVector(1.0, 1.0, 1.0), 0.0, FinishMaterialId(EFinish::Matte));
			Model.Block(FVector(3.0, 0.0, 0.0), FVector(1.0, 1.0, 1.0), 0.1, FinishMaterialId(EFinish::CoatedBody));
			Model.Rod(FVector(6.0, 0.0, 0.0), FVector(6.0, 2.0, 1.0), 0.05, FinishMaterialId(EFinish::MachinedTrim));
			Model.Turned(FVector(9.0, 0.0, 0.0), FVector::YAxisVector, {FVector2D(0.0, 0.0), FVector2D(0.2, 0.0), FVector2D(0.2, 0.3), FVector2D(0.0, 0.3)}, FinishMaterialId(EFinish::Brass));
			Model.Cable({FVector(12.0, 0.0, 0.0), FVector(12.5, 0.5, 0.0), FVector(13.0, 0.0, 0.5)}, 0.01, FinishMaterialId(EFinish::Matte));

			TestEqual(TEXT("Triangles facing against their normals"), TrianglesFacingAgainstNormals(Model.InWorld(Finishes)), 0);
		});

		It(TEXT("winds the carried triangles as the engine winds its own"), [this, Finishes]() {
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector::ZeroVector, FVector(1.0, 1.0, 1.0), 0.0, 0);
			const TValueOrError<FMeshDescription, FString> Carried = DynamicMeshAssetWriter::ToMeshDescription(Model.InWorld(Finishes), Finishes);

			UDynamicMesh* const EngineBox = NewObject<UDynamicMesh>(GetTransientPackage());
			UGeometryScriptLibrary_MeshPrimitiveFunctions::AppendBox(EngineBox, FGeometryScriptPrimitiveOptions(), FTransform::Identity, 100.0f, 100.0f, 100.0f);
			FMeshDescription Engine;
			FStaticMeshAttributes(Engine).Register();
			EngineBox->ProcessMesh([&Engine](const UE::Geometry::FDynamicMesh3& Mesh) {
				FDynamicMeshToMeshDescription().Convert(&Mesh, Engine);
			});

			if (TestTrue(TEXT("Described"), Carried.HasValue()))
			{
				TestTrue(FString::Printf(TEXT("Carried %f and the engine's %f wind alike"), Winding(Carried.GetValue()), Winding(Engine)), Winding(Carried.GetValue()) * Winding(Engine) > 0.0);
			}
		});
	});

	Describe(TEXT("Material ids"), [this]() {
		It(TEXT("draws a rounded block's corners with the block's material"), [this]() {
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector::ZeroVector, FVector(0.5, 0.5, 0.5), 0.05, 3);

			TestEqual(TEXT("Material ids"), MaterialIds(Model.Mesh()).Array(), TArray<int32>{3});
		});

		It(TEXT("draws a turned piece and a rounded drum with their materials"), [this]() {
			FPlanModel Model = FPlanModel::ForProp();
			Model.Turned(FVector::ZeroVector, FVector::YAxisVector, {FVector2D(0.0, 0.0), FVector2D(0.1, 0.0), FVector2D(0.1, 0.2), FVector2D(0.0, 0.2)}, 2);
			Model.Drum(FVector(1.0, 0.0, 0.0), FVector::ZAxisVector, 0.1, 0.02, 0.003, 2);

			TestEqual(TEXT("Material ids"), MaterialIds(Model.Mesh()).Array(), TArray<int32>{2});
		});

		It(TEXT("keeps a revolved profile's points near its axis, modelling in centimetres"), [this]() {
			// A profile point 4 mm from the axis is kept: a tolerance of 0.1 units in metres would have welded it onto the axis.
			FPlanModel Model = FPlanModel::ForProp();
			Model.Turned(FVector::ZeroVector, FVector::YAxisVector, {FVector2D(0.004, 0.0), FVector2D(0.1, 0.0), FVector2D(0.1, 0.2), FVector2D(0.004, 0.2)}, 0);

			double Narrowest = TNumericLimits<double>::Max();

			for (const int32 Vertex : Model.Mesh().VertexIndicesItr())
			{
				const FVector3d Position = Model.Mesh().GetVertex(Vertex);
				Narrowest = FMath::Min(Narrowest, FVector2d(Position.X, Position.Z).Length());
			}

			TestEqual(TEXT("Radius at its narrowest, centimetres"), Narrowest, 0.4, 0.05);
			TestTrue(TEXT("Modelled without error"), !Model.Error().IsSet());
		});
	});

	Describe(TEXT("Rods"), [this]() {
		It(TEXT("are cut along their length into facets no longer than the detail's segment, so ray tracing bounds a long diagonal piece in short boxes"), [this]() {
			// A roof brace's diagonal: 6.6 m from corner to corner of its bay.
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Rod(FVector(-3.0, -1.4, 0.0), FVector(3.0, 1.4, 0.0), 0.05, 0);

			const UE::Geometry::FDynamicMesh3& Mesh = Model.Mesh();
			double Longest = 0.0;

			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				const UE::Geometry::FIndex3i Corners = Mesh.GetTriangle(Triangle);

				for (int32 Corner = 0; Corner < 3; ++Corner)
				{
					Longest = FMath::Max(Longest, FVector3d::Distance(Mesh.GetVertex(Corners[Corner]), Mesh.GetVertex(Corners[(Corner + 1) % 3])) / StageSpace::CentimetresPerMetre);
				}
			}

			TestTrue(FString::Printf(TEXT("The longest edge, %.3f m, is no longer than a segment's diagonal"), Longest), Longest <= FMath::Sqrt(FMath::Square(0.5) + FMath::Square(0.05)) + 0.001);
		});
	});

	Describe(TEXT("Texture coordinates"), [this, Finishes]() {
		It(TEXT("run from 0 to 1 over each face of a block drawn with a finish"), [this, Finishes]() {
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector::ZeroVector, FVector(2.0, 1.0, 3.0), 0.0, FinishMaterialId(EFinish::Matte));

			const FBox2D Range = UvRange(Model.InWorld(Finishes));

			TestTrue(FString::Printf(TEXT("Range %s"), *Range.ToString()), Range.Min.Equals(FVector2D::ZeroVector, 0.001) && Range.Max.Equals(FVector2D(1.0, 1.0), 0.001));
		});

		It(TEXT("measure the plan's metres on a face drawn with a surface material"), [this]() {
			const TArray<FMeshSlot> Wall = {MeshAssetWriter::MaterialSlot(StageAssets::WallMaterial)};
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Block(FVector(0.0, 1.5, 0.0), FVector(4.0, 3.0, 0.5), 0.0, 0);

			const UE::Geometry::FDynamicMesh3 Mesh = Model.InWorld(Wall);
			const UE::Geometry::FDynamicMeshUVOverlay* const Uvs = Mesh.Attributes()->PrimaryUV();
			int32 Disagreeing = 0;

			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				const UE::Geometry::FIndex3i Corners = Mesh.GetTriangle(Triangle);
				const UE::Geometry::FIndex3i Elements = Uvs->GetTriangle(Triangle);

				for (int32 Corner = 0; Corner < 3; ++Corner)
				{
					const int32 Next = (Corner + 1) % 3;
					const double Edge = FVector3d::Distance(Mesh.GetVertex(Corners[Corner]), Mesh.GetVertex(Corners[Next])) / StageSpace::CentimetresPerMetre;
					const double UvEdge = FVector2f::Distance(Uvs->GetElement(Elements[Corner]), Uvs->GetElement(Elements[Next]));

					Disagreeing += FMath::IsNearlyEqual(Edge, UvEdge, 0.001) ? 0 : 1;
				}
			}

			TestEqual(TEXT("Edges whose length in texture space is not their length in metres"), Disagreeing, 0);
		});

		It(TEXT("run across a block's face toward the audience in u and down it in v, as a screen's content reads"), [this, Finishes]() {
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector::ZeroVector, FVector(2.0, 1.0, 3.0), 0.0, FinishMaterialId(EFinish::MeterBars));

			const UE::Geometry::FDynamicMesh3& Mesh = Model.Mesh();
			const UE::Geometry::FDynamicMeshUVOverlay* const Uvs = Mesh.Attributes()->PrimaryUV();
			int32 Corners = 0;
			int32 Disagreeing = 0;

			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				if (Mesh.GetTriNormal(Triangle).Z < 0.99)
				{
					continue;
				}

				const UE::Geometry::FIndex3i Vertices = Mesh.GetTriangle(Triangle);
				const UE::Geometry::FIndex3i Elements = Uvs->GetTriangle(Triangle);

				for (int32 Corner = 0; Corner < 3; ++Corner)
				{
					// The face is 2 m across and 1 m up: its left edge at u 0, its top edge at v 0.
					const FVector3d Position = Mesh.GetVertex(Vertices[Corner]) / StageSpace::CentimetresPerMetre;
					const FVector2f Uv = Uvs->GetElement(Elements[Corner]);

					++Corners;
					Disagreeing += FMath::IsNearlyEqual(Uv.X, Position.X / 2.0 + 0.5, 0.001) && FMath::IsNearlyEqual(Uv.Y, 0.5 - Position.Y, 0.001) ? 0 : 1;
				}
			}

			TestEqual(TEXT("Corners of the face toward the audience"), Corners, 6);
			TestEqual(TEXT("Corners whose u is not across and v not down"), Disagreeing, 0);
		});

		It(TEXT("run across a plane's width in u and down its height in v"), [this, Finishes]() {
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Plane(FVector2D(4.0, 1.0), FTransform::Identity, 0);

			const UE::Geometry::FDynamicMesh3& Mesh = Model.Mesh();
			const UE::Geometry::FDynamicMeshUVOverlay* const Uvs = Mesh.Attributes()->PrimaryUV();
			int32 Disagreeing = 0;

			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				const UE::Geometry::FIndex3i Corners = Mesh.GetTriangle(Triangle);
				const UE::Geometry::FIndex3i Elements = Uvs->GetTriangle(Triangle);

				for (int32 Corner = 0; Corner < 3; ++Corner)
				{
					const FVector3d Position = Mesh.GetVertex(Corners[Corner]) / StageSpace::CentimetresPerMetre;
					const FVector2f Uv = Uvs->GetElement(Elements[Corner]);

					Disagreeing += FMath::IsNearlyEqual(Uv.X, Position.X / 4.0 + 0.5, 0.001) && FMath::IsNearlyEqual(Uv.Y, 0.5 - Position.Y, 0.001) ? 0 : 1;
				}
			}

			TestEqual(TEXT("Corners whose u is not along x and v not down y"), Disagreeing, 0);
		});
	});
}

#endif
