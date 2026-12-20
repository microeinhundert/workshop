#include "Misc/AutomationTest.h"

#include "StaticMeshAttributes.h"
#include "StaticMeshOperations.h"

#include "Kernel/MeshAssembly.h"
#include "Kernel/ThreePrimitives.h"
#include "Tests/OriginalGolden.h"

#if WITH_DEV_AUTOMATION_TESTS

// The numbers are what the original's `assembly` (Perihelion.html, line 250) gives in Node for the same calls, with three.js r179 from line 10: the pieces are those of `golden.mjs`'s "assembly",
// whose `done()` merges them and counts each finish's vertices (its `finishId` attribute) and triangles.
BEGIN_DEFINE_SPEC(FMeshAssemblySpec, "Perihelion.MeshAssembly", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** One assembly with every helper, at the original's tessellation: a bevelled pad, a plain pad, a drum turned about x, a rod and a torus turned about y. */
Perihelion::FMeshAssembly Assembled() const
{
	using Perihelion::EFinish;

	Perihelion::FMeshAssembly Assembly(Perihelion::FTessellation::Literal());
	Assembly.Pad(FVector(0.0, -0.441, 0.0), FVector(0.68, 0.148, 0.404), 0.054, EFinish::CoatedBody);
	Assembly.Pad(FVector(0.0, -0.435, 0.202), FVector(0.147, 0.061, 0.008), 0.0, EFinish::Matte);
	Assembly.Drum(FVector(0.0, 0.0, -0.278), 0.113, 0.012, EFinish::PerforatedGrille, UE_DOUBLE_HALF_PI);
	Assembly.Rod(FVector(0.22, -0.532, -0.29), FVector(0.22, -0.532, 0.29), 0.021, EFinish::MachinedTrim);
	Assembly.Add(Perihelion::ThreePrimitives::Torus(0.045, 0.012, 6, 16), EFinish::MachinedTrim, FVector(0.22, -0.573, 0.28), FVector(0.0, UE_DOUBLE_HALF_PI, 0.0));

	return Assembly;
}

END_DEFINE_SPEC(FMeshAssemblySpec)

void FMeshAssemblySpec::Define()
{
	It(TEXT("merges its pieces as the original's assembly does"), [this]() {
		// The original merges without groups; the assembly keeps one per piece for its finishes, which the next cases test.
		Perihelion::FOriginalGeometry Merged = Assembled().Geometry();
		Merged.Groups.Reset();

		Perihelion::OriginalGolden::Test(*this, Merged,
			{.VertexCount = 525,
				.IndexCount = 1848,
				.Groups = {},
				.Min = FVector(-0.340000004, -0.629999995, -0.289999992),
				.Max = FVector(0.340000004, 0.112999998, 0.337000012),
				.Indices = 1436904,
				.Positions = -1382.11733,
				.Normals = -78.790931,
				.TextureCoordinates = 3174.12611,
				.Samples = {{0, FVector(0.317176908, -0.389823079, 0.179176912), FVector(0.577350259, 0.577350259, 0.577350259), FVector2D(0.0, 1.0)},
					{262, FVector(-0.056499999, -0.0978608727, -0.272000015), FVector(-0.5, -0.866025388, 5.30287624e-17), FVector2D(0.916666687, 1.0)},
					{524, FVector(0.219999999, -0.573000014, 0.223000005), FVector(-1.83697028e-16, -2.44929371e-16, -1.0), FVector2D(1.0, 1.0)}}});
	});

	It(TEXT("draws each finish's triangles in the slot named after it"), [this]() {
		const FMeshDescription Description = Assembled().Done();
		const FStaticMeshConstAttributes Attributes(Description);
		const TPolygonGroupAttributesConstRef<FName> SlotNames = Attributes.GetPolygonGroupMaterialSlotNames();

		TMap<FName, int32> Triangles;

		for (const FTriangleID Triangle : Description.Triangles().GetElementIDs())
		{
			++Triangles.FindOrAdd(SlotNames[Description.GetTrianglePolygonGroup(Triangle)]);
		}

		const TMap<FName, int32> Expected = {{TEXT("CoatedBody"), 300}, {TEXT("MachinedTrim"), 208}, {TEXT("Matte"), 12}, {TEXT("PerforatedGrille"), 96}};

		TestEqual(TEXT("Slots"), Description.PolygonGroups().Num(), Expected.Num());

		for (const TPair<FName, int32>& Finish : Expected)
		{
			TestEqual(FString::Printf(TEXT("Triangles of %s"), *Finish.Key.ToString()), Triangles.FindRef(Finish.Key), Finish.Value);
		}
	});

	It(TEXT("carries each vertex's finish in the second texture coordinate channel"), [this]() {
		const FMeshDescription Description = Assembled().Done();
		const TVertexInstanceAttributesConstRef<FVector2f> TextureCoordinates = FStaticMeshConstAttributes(Description).GetVertexInstanceUVs();

		TestEqual(TEXT("Channels"), TextureCoordinates.GetNumChannels(), 2);

		TMap<int32, int32> Vertices;

		for (const FVertexInstanceID Instance : Description.VertexInstances().GetElementIDs())
		{
			++Vertices.FindOrAdd(FMath::RoundToInt32(TextureCoordinates.Get(Instance, 1).X));
		}

		const TMap<int32, int32> Expected = {{0, 216}, {1, 137}, {2, 24}, {3, 148}};

		TestEqual(TEXT("Finishes"), Vertices.Num(), Expected.Num());

		for (const TPair<int32, int32>& Finish : Expected)
		{
			TestEqual(FString::Printf(TEXT("Vertices of finish %d"), Finish.Key), Vertices.FindRef(Finish.Key), Finish.Value);
		}
	});

	It(TEXT("faces every triangle the way its vertices' normals point, after the turn into Unreal's space"), [this]() {
		FMeshDescription Description = Assembled().Done();
		FStaticMeshAttributes Attributes(Description);
		Attributes.RegisterTriangleNormalAndTangentAttributes();
		FStaticMeshOperations::ComputeTriangleTangentsAndNormals(Description, UE_SMALL_NUMBER, TEXT("MeshAssemblySpec"));

		const TTriangleAttributesRef<FVector3f> TriangleNormals = Attributes.GetTriangleNormals();
		const TVertexInstanceAttributesRef<FVector3f> Normals = Attributes.GetVertexInstanceNormals();
		int32 Facing = 0;
		int32 Measured = 0;

		for (const FTriangleID Triangle : Description.Triangles().GetElementIDs())
		{
			const FVector3f Face = TriangleNormals[Triangle];

			// A triangle without area, such as the rod's cap seam, has no facing to compare.
			if (Face.IsNearlyZero())
			{
				continue;
			}

			FVector3f Corners = FVector3f::ZeroVector;

			for (const FVertexInstanceID Instance : Description.GetTriangleVertexInstances(Triangle))
			{
				Corners += Normals[Instance];
			}

			++Measured;
			Facing += FVector3f::DotProduct(Face, Corners) > 0.0f ? 1 : 0;
		}

		TestTrue(TEXT("Triangles measured"), Measured > 600);
		TestEqual(TEXT("Triangles facing along their normals"), Facing, Measured);
	});
}

#endif
