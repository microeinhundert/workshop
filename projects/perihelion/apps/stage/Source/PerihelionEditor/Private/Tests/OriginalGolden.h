#pragma once

#include "CoreMinimal.h"
#include "Misc/AutomationTest.h"

#include "Kernel/OriginalGeometry.h"

/**
 * What the Specs of the kernel compare a geometry with: numbers that three.js r179 (the bundle on line 10 of `reference/Perihelion.html`) and the original's own helpers give for the same call,
 * run in Node. The signatures are weighted sums that change with any vertex's value or order: positions Σ wᵢ(x + 2y + 3z) and normals alike, texture coordinates Σ wᵢ(u + 2v), with
 * wᵢ = (i mod 7) + 1 over the vertices, and indices Σ ((k mod 5) + 1)·index_k over the index buffer; three.js's values are rounded to 9 significant digits.
 */
namespace Perihelion::OriginalGolden
{
	/** One vertex as three.js stores it. */
	struct FSample
	{
		int32 Vertex = 0;
		FVector Position;
		FVector Normal;
		FVector2D TextureCoordinate;
	};

	/** What three.js gives for one geometry. */
	struct FGolden
	{
		int32 VertexCount = 0;
		int32 IndexCount = 0;
		TArray<FIntVector> Groups;
		FVector Min;
		FVector Max;
		int64 Indices = 0;
		double Positions = 0.0;
		double Normals = 0.0;
		double TextureCoordinates = 0.0;
		TArray<FSample> Samples;
	};

	/** The tolerance of a value three.js gave to 9 significant digits, after single-precision storage and the compiler's own rounding order. */
	inline bool IsNear(const double Actual, const double Expected)
	{
		return FMath::Abs(Actual - Expected) <= FMath::Max(1e-6, FMath::Abs(Expected) * 1e-6);
	}

	/** Tests a geometry against three.js's numbers for the same call. */
	inline void Test(FAutomationTestBase& Test, const FOriginalGeometry& Geometry, const FGolden& Golden)
	{
		Test.TestEqual(TEXT("Vertices"), Geometry.VertexCount(), Golden.VertexCount);
		Test.TestEqual(TEXT("Indices"), Geometry.Indices.Num(), Golden.IndexCount);

		TArray<FIntVector> Groups;

		for (const FOriginalGroup& Group : Geometry.Groups)
		{
			Groups.Add(FIntVector(Group.Start, Group.Count, Group.MaterialIndex));
		}

		Test.TestEqual(TEXT("Groups"), Groups, Golden.Groups);

		if (Geometry.VertexCount() != Golden.VertexCount)
		{
			return;
		}

		const FBox3f Bounds = Geometry.Bounds();
		Test.TestTrue(FString::Printf(TEXT("Bounds' minimum %s near %s"), *FVector(Bounds.Min).ToString(), *Golden.Min.ToString()), IsNear(Bounds.Min.X, Golden.Min.X) && IsNear(Bounds.Min.Y, Golden.Min.Y) && IsNear(Bounds.Min.Z, Golden.Min.Z));
		Test.TestTrue(FString::Printf(TEXT("Bounds' maximum %s near %s"), *FVector(Bounds.Max).ToString(), *Golden.Max.ToString()), IsNear(Bounds.Max.X, Golden.Max.X) && IsNear(Bounds.Max.Y, Golden.Max.Y) && IsNear(Bounds.Max.Z, Golden.Max.Z));

		int64 Indices = 0;
		double Positions = 0.0;
		double Normals = 0.0;
		double TextureCoordinates = 0.0;

		for (int32 Index = 0; Index < Geometry.Indices.Num(); ++Index)
		{
			Indices += static_cast<int64>(Index % 5 + 1) * Geometry.Indices[Index];
		}

		for (int32 Vertex = 0; Vertex < Geometry.VertexCount(); ++Vertex)
		{
			const double Weight = Vertex % 7 + 1;
			const FVector3f& Position = Geometry.Positions[Vertex];
			const FVector3f& Normal = Geometry.Normals[Vertex];
			const FVector2f& TextureCoordinate = Geometry.TextureCoordinates[Vertex];

			Positions += Weight * (double(Position.X) + 2.0 * double(Position.Y) + 3.0 * double(Position.Z));
			Normals += Weight * (double(Normal.X) + 2.0 * double(Normal.Y) + 3.0 * double(Normal.Z));
			TextureCoordinates += Weight * (double(TextureCoordinate.X) + 2.0 * double(TextureCoordinate.Y));
		}

		Test.TestEqual(TEXT("Index signature"), Indices, Golden.Indices);
		Test.TestTrue(FString::Printf(TEXT("Position signature %.9g near %.9g"), Positions, Golden.Positions), IsNear(Positions, Golden.Positions));
		Test.TestTrue(FString::Printf(TEXT("Normal signature %.9g near %.9g"), Normals, Golden.Normals), IsNear(Normals, Golden.Normals));
		Test.TestTrue(FString::Printf(TEXT("Texture coordinate signature %.9g near %.9g"), TextureCoordinates, Golden.TextureCoordinates), IsNear(TextureCoordinates, Golden.TextureCoordinates));

		for (const FSample& Sample : Golden.Samples)
		{
			const FVector Position(Geometry.Positions[Sample.Vertex]);
			const FVector Normal(Geometry.Normals[Sample.Vertex]);
			const FVector2D TextureCoordinate(Geometry.TextureCoordinates[Sample.Vertex]);

			Test.TestTrue(FString::Printf(TEXT("Vertex %d at %s, not %s"), Sample.Vertex, *Position.ToString(), *Sample.Position.ToString()), Position.Equals(Sample.Position, 1e-6));
			Test.TestTrue(FString::Printf(TEXT("Vertex %d's normal %s, not %s"), Sample.Vertex, *Normal.ToString(), *Sample.Normal.ToString()), Normal.Equals(Sample.Normal, 1e-6));
			Test.TestTrue(FString::Printf(TEXT("Vertex %d's texture coordinate %s, not %s"), Sample.Vertex, *TextureCoordinate.ToString(), *Sample.TextureCoordinate.ToString()), TextureCoordinate.Equals(Sample.TextureCoordinate, 1e-6));
		}
	}
}
