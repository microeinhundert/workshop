#include "Misc/AutomationTest.h"

#include "Algo/Reverse.h"
#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"
#include "DynamicMeshToMeshDescription.h"
#include "GeometryScript/MeshPrimitiveFunctions.h"
#include "Selections/MeshConnectedComponents.h"
#include "StaticMeshAttributes.h"
#include "UDynamicMesh.h"
#include "UObject/Package.h"

#include "Kernel/DynamicMeshAssetWriter.h"
#include "Kernel/MeshAssetWriter.h"
#include "Kernel/PlanModel.h"
#include "Kernel/SurfaceLayout.h"
#include "StageAssets.h"
#include "StageSpace.h"
#include "Tests/MeshFacts.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The pieces a model is made of: how they stand in Unreal's world, which way they face, how closely they follow their
 * shapes, and how they are laid out for the materials.
 */
BEGIN_DEFINE_SPEC(FPlanModelSpec, "Perihelion.PlanModel", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A millimetre in Unreal's centimetres.
 */
static constexpr double Millimetre = 0.1;

/**
 * A mesh's bounds.
 */
static FBox Bounds(const UE::Geometry::FDynamicMesh3& Mesh)
{
	const UE::Geometry::FAxisAlignedBox3d Box = Mesh.GetBounds();

	return FBox(Box.Min, Box.Max);
}

/**
 * The range of a mesh's texture coordinates in a layer.
 */
static FBox2D UvRange(const UE::Geometry::FDynamicMesh3& Mesh, const int32 Layer = 0)
{
	const UE::Geometry::FDynamicMeshUVOverlay* const Uvs = Mesh.Attributes()->GetUVLayer(Layer);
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

/**
 * How a mesh description's triangles wind against its normals: the sum over its triangles of their winding's cross
 * product along the normal at their first corner.
 */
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

/**
 * How many triangles of a mesh in Unreal's world show a layer mirrored: seen from outside (along the corners' normals),
 * a layout read the right way round runs u to the screen's right and v down it, which in Unreal's left-handed axes
 * makes the surface's u direction crossed with its v direction point out of it.
 */
static int32 MirroredTriangles(const UE::Geometry::FDynamicMesh3& Mesh, const int32 Layer)
{
	const UE::Geometry::FDynamicMeshUVOverlay* const Uvs = Mesh.Attributes()->GetUVLayer(Layer);
	const UE::Geometry::FDynamicMeshNormalOverlay* const Normals = Mesh.Attributes()->PrimaryNormals();
	int32 Mirrored = 0;

	for (const int32 Triangle : Mesh.TriangleIndicesItr())
	{
		// A triangle without a layout or normals counts as mirrored: it cannot be read the right way round.
		if (!Uvs->IsSetTriangle(Triangle) || !Normals->IsSetTriangle(Triangle))
		{
			++Mirrored;
			continue;
		}

		const UE::Geometry::FIndex3i Vertices = Mesh.GetTriangle(Triangle);
		const UE::Geometry::FIndex3i Elements = Uvs->GetTriangle(Triangle);
		const UE::Geometry::FIndex3i NormalElements = Normals->GetTriangle(Triangle);
		const FVector3d Out = FVector3d(Normals->GetElement(NormalElements.A) + Normals->GetElement(NormalElements.B) + Normals->GetElement(NormalElements.C));
		const FVector3d EdgeA = Mesh.GetVertex(Vertices.B) - Mesh.GetVertex(Vertices.A);
		const FVector3d EdgeB = Mesh.GetVertex(Vertices.C) - Mesh.GetVertex(Vertices.A);
		const FVector2d UvA = FVector2d(Uvs->GetElement(Elements.B) - Uvs->GetElement(Elements.A));
		const FVector2d UvB = FVector2d(Uvs->GetElement(Elements.C) - Uvs->GetElement(Elements.A));
		const double Determinant = UvA.X * UvB.Y - UvA.Y * UvB.X;

		// The surface's u and v directions crossed are the edges crossed over the texture's determinant.
		if (FMath::Abs(Determinant) > 1e-9 && EdgeA.Cross(EdgeB).Dot(Out) / Determinant <= 0.0)
		{
			++Mirrored;
		}
	}

	return Mirrored;
}

/**
 * The farthest the middle of an edge around a rod along y lies inside the rod's radius, metres: how far its facets
 * stray from its circle.
 */
static double StrayFromCircle(const UE::Geometry::FDynamicMesh3& Mesh, const double Radius)
{
	double Stray = 0.0;

	for (const int32 Edge : Mesh.EdgeIndicesItr())
	{
		const UE::Geometry::FIndex2i Ends = Mesh.GetEdgeV(Edge);
		const FVector3d A = Mesh.GetVertex(Ends.A) / Perihelion::StageSpace::CentimetresPerMetre;
		const FVector3d B = Mesh.GetVertex(Ends.B) / Perihelion::StageSpace::CentimetresPerMetre;

		// An edge around the rod's side: both ends on its radius at one height.
		if (FMath::IsNearlyEqual(A.Y, B.Y, 1e-6) && FMath::IsNearlyEqual(FVector2d(A.X, A.Z).Size(), Radius, 1e-6) && FMath::IsNearlyEqual(FVector2d(B.X, B.Z).Size(), Radius, 1e-6))
		{
			const FVector3d Middle = 0.5 * (A + B);
			Stray = FMath::Max(Stray, Radius - FVector2d(Middle.X, Middle.Z).Size());
		}
	}

	return Stray;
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

			const FBox Actual = Bounds(MoveTemp(Model).InWorld(Finishes));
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

			TestEqual(TEXT("Triangles facing against their normals"), MeshFacts::TrianglesFacingAgainstNormals(MoveTemp(Model).InWorld(Finishes)), 0);
		});

		It(TEXT("winds the carried triangles as the engine winds its own"), [this, Finishes]() {
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector::ZeroVector, FVector(1.0, 1.0, 1.0), 0.0, 0);
			const TValueOrError<FMeshDescription, FString> Carried = DynamicMeshAssetWriter::ToMeshDescription(MoveTemp(Model).InWorld(Finishes), Finishes);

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

	Describe(TEXT("Blocks"), [this]() {
		It(TEXT("round every edge, even one drawn sharp, by at least the detail's least radius"), [this]() {
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector::ZeroVector, FVector(0.4, 0.2, 0.1), 0.0, 0);

			const FBox Bounds = MeshFacts::PlanBounds(Model);

			TestEqual(TEXT("The block's size"), Bounds.GetSize(), FVector(0.4, 0.2, 0.1), 0.0001);
			TestEqual(TEXT("Vertices on its sharp top front edge"), MeshFacts::VerticesNearLine(Model, FVector(-0.2, 0.1, 0.05), FVector(0.2, 0.1, 0.05), 0.0002), 0);
		});
	});

	Describe(TEXT("Material ids"), [this]() {
		It(TEXT("draws a rounded block's corners with the block's material"), [this]() {
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector::ZeroVector, FVector(0.5, 0.5, 0.5), 0.05, 3);

			TestEqual(TEXT("Material ids"), MeshFacts::MaterialIds(Model.Mesh()), TArray<int32>{3});
		});

		It(TEXT("draws a turned piece and a rounded drum with their materials"), [this]() {
			FPlanModel Model = FPlanModel::ForProp();
			Model.Turned(FVector::ZeroVector, FVector::YAxisVector, {FVector2D(0.0, 0.0), FVector2D(0.1, 0.0), FVector2D(0.1, 0.2), FVector2D(0.0, 0.2)}, 2);
			Model.Drum(FVector(1.0, 0.0, 0.0), FVector::ZAxisVector, 0.1, 0.02, 0.003, 2);

			TestEqual(TEXT("Material ids"), MeshFacts::MaterialIds(Model.Mesh()), TArray<int32>{2});
		});

		It(TEXT("keeps a revolved profile's points near its axis, modelling in centimetres"), [this]() {
			// A profile point 4 mm from the axis is kept: a tolerance of 0.1 units in metres would have welded it onto
			// the axis.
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

	Describe(TEXT("Bent tubes"), [this]() {
		It(TEXT("are one piece from end to end, as thick in their bends as on their straight runs"), [this]() {
			// A rail's end: 1 m along, then down over a quarter turn on a radius of 14.5 cm.
			const FVector From(0.0, 1.0, 0.0);
			const FVector Turn(0.0, 1.0, -1.0);
			const FVector To(0.0, 0.0, -1.0);
			const FVector Pivot = Turn + FVector(0.0, -0.145, 0.145);
			FPlanModel Model = FPlanModel::ForProp();
			Model.BentTube({From, Turn, To}, 0.145, 0.024, 0);

			UE::Geometry::FMeshConnectedComponents Pieces(&Model.Mesh());
			Pieces.FindConnectedTriangles();
			TestEqual(TEXT("Pieces"), Pieces.Num(), 1);

			double Thinnest = 1.0;
			double Thickest = 0.0;
			int32 InBend = 0;

			for (const int32 Vertex : Model.Mesh().VertexIndicesItr())
			{
				const FVector Point = Model.Mesh().GetVertex(Vertex) / StageSpace::CentimetresPerMetre;
				const FVector FromPivot(0.0, Point.Y - Pivot.Y, Point.Z - Pivot.Z);
				const bool bIsInBend = FromPivot.Y > 0.001 && FromPivot.Z < -0.001;
				const double Off = bIsInBend ? FVector2D(FromPivot.Size() - 0.145, Point.X).Size() : FMath::Min(FMath::PointDistToSegment(Point, From, Turn), FMath::PointDistToSegment(Point, Turn, To));

				// The middle of a cap lies on the axis.
				if (Off > 0.001)
				{
					Thinnest = FMath::Min(Thinnest, Off);
					Thickest = FMath::Max(Thickest, Off);
				}

				InBend += bIsInBend ? 1 : 0;
			}

			TestTrue(TEXT("The bend is sampled"), InBend > 0);
			TestEqual(TEXT("The thinnest, metres"), Thinnest, 0.024, 0.0002);
			TestEqual(TEXT("The thickest, metres"), Thickest, 0.024, 0.0002);
			TestTrue(TEXT("Modelled without error"), !Model.Error().IsSet());
		});

		It(TEXT("follow their bend within a tenth of a millimetre on its outer side"), [this]() {
			FPlanModel Model = FPlanModel::ForProp();
			Model.BentTube({FVector(0.0, 1.0, 0.0), FVector(0.0, 1.0, -1.0), FVector(0.0, 0.0, -1.0)}, 0.145, 0.024, 0);
			const FVector Pivot(0.0, 0.855, -0.855);
			double Stray = 0.0;

			for (const int32 Edge : Model.Mesh().EdgeIndicesItr())
			{
				const UE::Geometry::FIndex2i Ends = Model.Mesh().GetEdgeV(Edge);
				const FVector A = Model.Mesh().GetVertex(Ends.A) / StageSpace::CentimetresPerMetre - Pivot;
				const FVector B = Model.Mesh().GetVertex(Ends.B) / StageSpace::CentimetresPerMetre - Pivot;

				// An edge along the outermost line of the bend: both ends on its radius, in its plane.
				if (FMath::Abs(A.X) < 1e-6 && FMath::Abs(B.X) < 1e-6 && FMath::IsNearlyEqual(A.Size(), 0.169, 1e-5) && FMath::IsNearlyEqual(B.Size(), 0.169, 1e-5))
				{
					Stray = FMath::Max(Stray, 0.169 - (0.5 * (A + B)).Size());
				}
			}

			TestTrue(FString::Printf(TEXT("The facets stray %.4f mm from the bend"), Stray * 1000.0), Stray > 0.0 && Stray <= 0.0001 + 1e-6);
		});

		It(TEXT("run straight through a corner that does not turn, cut into facets no longer than the detail's segment"), [this]() {
			FPlanModel Model = FPlanModel::ForProp();
			Model.BentTube({FVector::ZeroVector, FVector(0.9, 0.6, 0.0), FVector(1.8, 1.2, 0.0)}, 0.145, 0.024, 0);
			double Longest = 0.0;

			for (const int32 Triangle : Model.Mesh().TriangleIndicesItr())
			{
				Longest = FMath::Max(Longest, Model.Mesh().GetTriBounds(Triangle).DiagonalLength() / StageSpace::CentimetresPerMetre);
			}

			TestTrue(FString::Printf(TEXT("The longest facet's box, %.3f m across"), Longest), Longest > 0.0 && Longest <= 0.51);
			TestEqual(TEXT("Triangles against their normals"), MeshFacts::TrianglesFacingAgainstNormals(Model.Mesh()), 0);
		});
	});

	Describe(TEXT("Profiles"), [this, Finishes]() {
		It(TEXT("run a section from one point to another, its first axis to the left of the way and its second up"), [this]() {
			// An angle of steel 20 cm wide at its foot and 10 cm tall, run 4 m toward the audience from z 1.
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Profile(TArray<FVector2D>{{0.0, 0.0}, {0.2, 0.0}, {0.2, 0.02}, {0.02, 0.02}, {0.02, 0.1}, {0.0, 0.1}}, FVector(1.0, 2.0, 1.0), FVector(1.0, 2.0, 5.0), FVector::YAxisVector, 0);

			const FBox Bounds = MeshFacts::PlanBounds(Model);
			TestEqual(TEXT("From"), Bounds.Min, FVector(1.0, 2.0, 1.0), 1e-4);
			TestEqual(TEXT("To"), Bounds.Max, FVector(1.2, 2.1, 5.0), 1e-4);
			TestTrue(TEXT("Modelled without error"), !Model.Error().IsSet());
		});

		It(TEXT("face outward whichever way the outline is wound"), [this, Finishes]() {
			const TArray<FVector2D> Outline = {{0.0, 0.0}, {0.3, 0.0}, {0.3, 0.2}, {0.0, 0.2}};

			for (const bool bIsTurned : {false, true})
			{
				TArray<FVector2D> Wound = Outline;

				if (bIsTurned)
				{
					Algo::Reverse(Wound);
				}

				FPlanModel Model = FPlanModel::ForStructure();
				Model.Profile(Wound, FVector::ZeroVector, FVector(2.0, 0.0, 0.0), FVector::YAxisVector, 0);
				const UE::Geometry::FDynamicMesh3& Mesh = Model.Mesh();
				const FVector3d Middle = Mesh.GetBounds().Center();
				int32 Inward = 0;

				for (const int32 Triangle : Mesh.TriangleIndicesItr())
				{
					Inward += Mesh.GetTriNormal(Triangle).Dot(Mesh.GetTriCentroid(Triangle) - Middle) > 0.0 ? 0 : 1;
				}

				TestTrue(TEXT("It has faces"), Mesh.TriangleCount() > 0);
				TestEqual(TEXT("Triangles that face inward"), Inward, 0);
				TestEqual(TEXT("Triangles against their normals"), MeshFacts::TrianglesFacingAgainstNormals(MoveTemp(Model).InWorld(Finishes)), 0);
			}
		});

		It(TEXT("are built of pieces of 4 m at most where they run far, each apart from the next, their layout running on"), [this, Finishes]() {
			const TArray<FVector2D> Outline = {{-0.1, -0.1}, {0.1, -0.1}, {0.1, 0.1}, {-0.1, 0.1}};
			FPlanModel Far = FPlanModel::ForStructure();
			Far.Profile(Outline, FVector(-49.0, 0.0, 0.0), FVector(49.0, 0.0, 0.0), FVector::YAxisVector, 0);
			const FBox Bounds = MeshFacts::PlanBounds(Far);
			TestEqual(TEXT("From"), Bounds.Min.X, -49.0, 1e-4);
			TestEqual(TEXT("To"), Bounds.Max.X, 49.0, 1e-4);

			UE::Geometry::FMeshConnectedComponents Pieces(&Far.Mesh());
			Pieces.FindConnectedTriangles();
			TestEqual(TEXT("Pieces"), Pieces.Num(), 25);

			for (const UE::Geometry::FMeshConnectedComponents::FComponent& Piece : Pieces)
			{
				UE::Geometry::FAxisAlignedBox3d Reach;

				for (const int32 Triangle : Piece.Indices)
				{
					Reach.Contain(Far.Mesh().GetTriBounds(Triangle));
				}

				TestTrue(FString::Printf(TEXT("A piece of %.2f m"), Reach.Width() / StageSpace::CentimetresPerMetre), Reach.Width() <= 4.1 * StageSpace::CentimetresPerMetre);
			}

			// Its ends, laid out flat about their middle, reach half the section past the start.
			TestEqual(TEXT("The layout along it"), UvRange(MoveTemp(Far).InWorld(Finishes)).GetSize().X, 98.0, 0.15);
		});

		It(TEXT("are cut along a slanting run, so ray tracing bounds it in short boxes, and left whole along the plan's axes"), [this]() {
			const TArray<FVector2D> Outline = {{-0.1, -0.1}, {0.1, -0.1}, {0.1, 0.1}, {-0.1, 0.1}};
			FPlanModel Slanting = FPlanModel::ForStructure();
			FPlanModel Level = FPlanModel::ForStructure();
			Slanting.Profile(Outline, FVector::ZeroVector, FVector(6.0, 7.4, 0.0), FVector::ZAxisVector, 0);
			Level.Profile(Outline, FVector::ZeroVector, FVector(8.0, 0.0, 0.0), FVector::YAxisVector, 0);
			double Longest = 0.0;

			for (const int32 Triangle : Slanting.Mesh().TriangleIndicesItr())
			{
				Longest = FMath::Max(Longest, Slanting.Mesh().GetTriBounds(Triangle).DiagonalLength() / StageSpace::CentimetresPerMetre);
			}

			TestTrue(FString::Printf(TEXT("The longest facet's box, %.2f m across"), Longest), Longest > 0.0 && Longest < 0.8);
			TestEqual(TEXT("Triangles of the level one: two a side and two an end"), Level.Mesh().TriangleCount(), 12);
		});

		It(TEXT("are measured in metres along the run in u and round the section in v, mirrored nowhere"), [this, Finishes]() {
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Profile(TArray<FVector2D>{{0.0, 0.0}, {0.5, 0.0}, {0.5, 0.25}, {0.0, 0.25}}, FVector::ZeroVector, FVector(0.0, 0.0, 3.0), FVector::YAxisVector, 0);
			const UE::Geometry::FDynamicMesh3 World = MoveTemp(Model).InWorld(Finishes);
			const FBox2D Range = UvRange(World);

			TestEqual(TEXT("Along"), Range.GetSize().X, 3.0, 1e-3);
			TestTrue(FString::Printf(TEXT("Round, %.3f m, at least the section's 1.5"), Range.GetSize().Y), Range.GetSize().Y >= 1.5 - 1e-3);
			TestEqual(TEXT("Mirrored triangles, metres"), MirroredTriangles(World, SurfaceLayout::MetresLayer), 0);
			TestEqual(TEXT("Mirrored triangles, piece"), MirroredTriangles(World, SurfaceLayout::PieceLayer), 0);
		});
	});

	Describe(TEXT("Round pieces"), [this]() {
		It(TEXT("follow a prop's circle within a tenth of a millimetre, and no finer than a quarter of that"), [this]() {
			// The moving head's barrel, 41 cm across, which the front row sees from 1.5 m.
			FPlanModel Model = FPlanModel::ForProp();
			Model.Rod(FVector::ZeroVector, FVector(0.0, 0.6, 0.0), 0.205, 0);

			const double Stray = StrayFromCircle(Model.Mesh(), 0.205);

			TestTrue(FString::Printf(TEXT("The facets stray %.4f mm from the circle"), Stray * 1000.0), Stray <= 0.0001 + 1e-7 && Stray >= 0.000025);
		});

		It(TEXT("follow the structure's circle within half a millimetre"), [this]() {
			// A truss chord, 48 mm across, which the Stage View sees from 4.7 m.
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Rod(FVector::ZeroVector, FVector(0.0, 2.0, 0.0), 0.024, 0);

			const double Stray = StrayFromCircle(Model.Mesh(), 0.024);

			TestTrue(FString::Printf(TEXT("The facets stray %.4f mm from the circle"), Stray * 1000.0), Stray <= 0.0005 + 1e-7 && Stray >= 0.0001);
		});

		It(TEXT("round a rod's end, so no edge of its cap is a razor"), [this]() {
			FPlanModel Model = FPlanModel::ForProp();
			Model.Rod(FVector::ZeroVector, FVector(0.0, 0.5, 0.0), 0.02, 0);

			const FBox Bounds = MeshFacts::PlanBounds(Model);
			int32 OnSharpRim = 0;

			for (const int32 Vertex : Model.Mesh().VertexIndicesItr())
			{
				const FVector3d Position = Model.Mesh().GetVertex(Vertex) / StageSpace::CentimetresPerMetre;
				OnSharpRim += FMath::IsNearlyEqual(FVector2d(Position.X, Position.Z).Size(), 0.02, 0.0002) && (Position.Y < 0.0002 || Position.Y > 0.4998) ? 1 : 0;
			}

			TestEqual(TEXT("The rod's length"), Bounds.Max.Y - Bounds.Min.Y, 0.5, 0.0001);
			TestEqual(TEXT("Vertices on a sharp rim of a cap"), OnSharpRim, 0);
		});
	});

	Describe(TEXT("Texture coordinates"), [this, Finishes]() {
		It(TEXT("measure every face of a block drawn with a finish in metres"), [this, Finishes]() {
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Block(FVector(0.0, 1.5, 0.0), FVector(4.0, 3.0, 0.5), 0.0, FinishMaterialId(EFinish::Matte));

			const UE::Geometry::FDynamicMesh3 Mesh = MoveTemp(Model).InWorld(Finishes);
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

					// A rounded edge's faces are measured on the face they lean toward, so they read a little short.
					Disagreeing += FMath::IsNearlyEqual(Edge, UvEdge, 0.001 + 0.3 * Edge * (Edge < 0.01 ? 1.0 : 0.0)) ? 0 : 1;
				}
			}

			TestEqual(TEXT("Edges whose length in texture space is not their length in metres"), Disagreeing, 0);
		});

		It(TEXT("measure a rod's side in metres along it and around it"), [this, Finishes]() {
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Rod(FVector::ZeroVector, FVector(0.0, 3.0, 0.0), 0.05, FinishMaterialId(EFinish::Matte));

			const UE::Geometry::FDynamicMesh3 Mesh = MoveTemp(Model).InWorld(Finishes);
			const UE::Geometry::FDynamicMeshUVOverlay* const Uvs = Mesh.Attributes()->PrimaryUV();
			FBox2D Side(ForceInit);

			// The side's triangles, which face square to the rod's axis (Unreal's z): the rod's 3 m less its rims,
			// rounded 3 mm at each end.
			for (const int32 Triangle : Mesh.TriangleIndicesItr())
			{
				if (FMath::Abs(Mesh.GetTriNormal(Triangle).Z) < 0.1)
				{
					for (const int32 Element : {Uvs->GetTriangle(Triangle).A, Uvs->GetTriangle(Triangle).B, Uvs->GetTriangle(Triangle).C})
					{
						Side += FVector2D(Uvs->GetElement(Element));
					}
				}
			}

			TestEqual(TEXT("Along"), Side.Max.X - Side.Min.X, 3.0 - 2.0 * 0.003, 0.001);
			TestEqual(TEXT("Around"), Side.Max.Y - Side.Min.Y, UE_TWO_PI * 0.05, 0.002);
		});

		It(TEXT("run from 0 to 1 over each face of a block drawn with a material laid out on faces"), [this]() {
			const TArray<FMeshSlot> Lens = {MeshAssetWriter::MaterialSlot(StageAssets::FinishMaterial(EFinish::LensGlass))};
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector::ZeroVector, FVector(2.0, 1.0, 3.0), 0.0, 0);

			const FBox2D Range = UvRange(MoveTemp(Model).InWorld(Lens));

			TestTrue(FString::Printf(TEXT("Range %s"), *Range.ToString()), Range.Min.Equals(FVector2D::ZeroVector, 0.001) && Range.Max.Equals(FVector2D(1.0, 1.0), 0.001));
		});

		It(TEXT("run in metres from the top left corner of an LED face, across in u and down in v, so its tiles start at the face's edges"), [this]() {
			const TArray<FMeshSlot> Led = {MeshAssetWriter::MaterialSlot(StageAssets::LedMaterial)};
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Plane(FVector2D(4.5, 1.0), FTransform(FVector(7.0, 3.0, -2.0)), 0);

			const UE::Geometry::FDynamicMesh3 World = MoveTemp(Model).InWorld(Led);
			const UE::Geometry::FDynamicMeshUVOverlay* const Uvs = World.Attributes()->GetUVLayer(SurfaceLayout::MetresLayer);
			int32 Disagreeing = 0;

			for (const int32 Triangle : World.TriangleIndicesItr())
			{
				const UE::Geometry::FIndex3i Corners = World.GetTriangle(Triangle);
				const UE::Geometry::FIndex3i Elements = Uvs->GetTriangle(Triangle);

				for (int32 Corner = 0; Corner < 3; ++Corner)
				{
					// The plane stands 4.5 m across and 1 m high around (7, 3, -2) of the plan: its left edge at u 0,
					// its top edge at v 0, a metre a unit.
					const FVector2f Uv = Uvs->GetElement(Elements[Corner]);
					const FVector Expected = StageSpace::Position(FVector(7.0 - 2.25 + Uv.X, 3.5 - Uv.Y, -2.0));
					Disagreeing += World.GetVertex(Corners[Corner]).Equals(Expected, 0.1) ? 0 : 1;
				}
			}

			TestEqual(TEXT("Corners not measured across and down from the top left, in metres"), Disagreeing, 0);
		});

		It(TEXT("lay a finish's lens and screens out on faces, the LED wall in metres on its faces, and every other material in metres"), [this]() {
			TestEqual(TEXT("The lens glass"), MeshAssetWriter::MaterialSlot(StageAssets::FinishMaterial(EFinish::LensGlass)).Layout, ETextureLayout::Face);
			TestEqual(TEXT("The LED wall"), MeshAssetWriter::MaterialSlot(StageAssets::LedMaterial).Layout, ETextureLayout::FaceMetres);
			TestEqual(TEXT("The coated body"), MeshAssetWriter::MaterialSlot(StageAssets::FinishMaterial(EFinish::CoatedBody)).Layout, ETextureLayout::Metres);
			TestEqual(TEXT("The deck"), MeshAssetWriter::MaterialSlot(StageAssets::DeckMaterial).Layout, ETextureLayout::Metres);
		});

		It(TEXT("lay a block's face toward the audience out across in u and down in v, as a screen's content reads"), [this]() {
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector::ZeroVector, FVector(2.0, 1.0, 3.0), 0.0, FinishMaterialId(EFinish::MeterBars));

			const UE::Geometry::FDynamicMesh3& Mesh = Model.Mesh();
			const UE::Geometry::FDynamicMeshUVOverlay* const Uvs = Mesh.Attributes()->GetUVLayer(SurfaceLayout::PieceLayer);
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
					// The face is 2 m across and 1 m up, its edges rounded by a millimetre: its left edge at u 0, its
					// top edge at v 0.
					const FVector3d Position = Mesh.GetVertex(Vertices[Corner]) / StageSpace::CentimetresPerMetre;
					const FVector2f Uv = Uvs->GetElement(Elements[Corner]);

					++Corners;
					Disagreeing += FMath::IsNearlyEqual(Uv.X, Position.X / 2.0 + 0.5, 0.001) && FMath::IsNearlyEqual(Uv.Y, 0.5 - Position.Y, 0.001) ? 0 : 1;
				}
			}

			TestTrue(TEXT("Corners of the face toward the audience"), Corners >= 6);
			TestEqual(TEXT("Corners whose u is not across and v not down"), Disagreeing, 0);
		});

		It(TEXT("lay a plane out across its width in u and down its height in v"), [this]() {
			FPlanModel Model = FPlanModel::ForStructure();
			Model.Plane(FVector2D(4.0, 1.0), FTransform::Identity, 0);

			const UE::Geometry::FDynamicMesh3& Mesh = Model.Mesh();
			const UE::Geometry::FDynamicMeshUVOverlay* const Uvs = Mesh.Attributes()->GetUVLayer(SurfaceLayout::PieceLayer);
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

		It(TEXT("mirror no layout of any piece, seen from outside in Unreal's world"), [this, Finishes]() {
			FPlanModel Model = FPlanModel::ForProp();
			Model.Block(FVector::ZeroVector, FVector(0.5, 0.3, 0.2), 0.02, FinishMaterialId(EFinish::Matte));
			Model.Rod(FVector(1.0, 0.0, 0.0), FVector(1.3, 0.4, 0.2), 0.03, FinishMaterialId(EFinish::Matte));
			Model.Drum(FVector(2.0, 0.0, 0.0), FVector::XAxisVector, 0.1, 0.03, 0.004, FinishMaterialId(EFinish::Matte));
			Model.Ring(FVector(3.0, 0.0, 0.0), FVector::ZAxisVector, 0.1, 0.01, FinishMaterialId(EFinish::Matte));
			Model.Turned(FVector(4.0, 0.0, 0.0), FVector::YAxisVector, {FVector2D(0.0, 0.3), FVector2D(0.1, 0.25), FVector2D(0.15, 0.1), FVector2D(0.15, 0.0), FVector2D(0.0, 0.0)}, FinishMaterialId(EFinish::Matte));
			Model.Cable({FVector(5.0, 0.0, 0.0), FVector(5.5, 0.3, 0.1), FVector(6.0, 0.0, 0.4)}, 0.01, FinishMaterialId(EFinish::Matte));
			Model.Plane(FVector2D(1.0, 0.5), FTransform(FVector(7.0, 0.0, 0.0)), FinishMaterialId(EFinish::Matte));
			Model.BentTube({FVector(8.0, 0.0, 0.0), FVector(8.0, 1.0, 0.0), FVector(8.8, 1.5, 0.3)}, 0.145, 0.024, FinishMaterialId(EFinish::Matte));

			const UE::Geometry::FDynamicMesh3 Mesh = MoveTemp(Model).InWorld(Finishes);

			TestEqual(TEXT("Triangles mirrored in metres"), MirroredTriangles(Mesh, SurfaceLayout::MetresLayer), 0);
			TestEqual(TEXT("Triangles mirrored in the piece layout"), MirroredTriangles(Mesh, SurfaceLayout::PieceLayer), 0);
		});
	});
}

#endif
