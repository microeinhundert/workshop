#include "Kernel/OriginalGeometry.h"

#include "Kernel/ThreeMath.h"

namespace Perihelion
{
	namespace
	{
		/** A stored single-precision vector, read as three.js reads a buffer attribute. */
		FVector Read(const FVector3f& Stored)
		{
			return FVector(Stored.X, Stored.Y, Stored.Z);
		}

		/** A vector stored in single precision, as three.js stores it in a buffer attribute. */
		FVector3f Store(const FVector& Vector)
		{
			return FVector3f(static_cast<float>(Vector.X), static_cast<float>(Vector.Y), static_cast<float>(Vector.Z));
		}
	}

	int32 FOriginalGeometry::VertexCount() const
	{
		return Positions.Num();
	}

	int32 FOriginalGeometry::TriangleCount() const
	{
		return (Indices.IsEmpty() ? Positions.Num() : Indices.Num()) / 3;
	}

	int32 FOriginalGeometry::Corner(const int32 Triangle, const int32 CornerIndex) const
	{
		const int32 Index = Triangle * 3 + CornerIndex;

		return Indices.IsEmpty() ? Index : Indices[Index];
	}

	FBox3f FOriginalGeometry::Bounds() const
	{
		return FBox3f(Positions);
	}

	FOriginalGeometry& FOriginalGeometry::RotateX(const double Angle)
	{
		return ApplyMatrix(ThreeMath::FMatrix4::RotationX(Angle));
	}

	FOriginalGeometry& FOriginalGeometry::RotateY(const double Angle)
	{
		return ApplyMatrix(ThreeMath::FMatrix4::RotationY(Angle));
	}

	FOriginalGeometry& FOriginalGeometry::RotateZ(const double Angle)
	{
		return ApplyMatrix(ThreeMath::FMatrix4::RotationZ(Angle));
	}

	FOriginalGeometry& FOriginalGeometry::Translate(const FVector& Offset)
	{
		return ApplyMatrix(ThreeMath::FMatrix4::Translation(Offset));
	}

	FOriginalGeometry& FOriginalGeometry::Scale(const FVector& Factors)
	{
		return ApplyMatrix(ThreeMath::FMatrix4::Scale(Factors));
	}

	FOriginalGeometry& FOriginalGeometry::ApplyQuaternion(const FQuat& Rotation)
	{
		return ApplyMatrix(ThreeMath::FMatrix4::RotationFromQuaternion(Rotation));
	}

	FOriginalGeometry& FOriginalGeometry::ApplyMatrix(const ThreeMath::FMatrix4& Matrix)
	{
		for (FVector3f& Position : Positions)
		{
			Position = Store(Matrix.TransformPoint(Read(Position)));
		}

		const ThreeMath::FMatrix3 NormalMatrix = Matrix.NormalMatrix();

		for (FVector3f& Normal : Normals)
		{
			Normal = Store(NormalMatrix.TransformNormal(Read(Normal)));
		}

		return *this;
	}

	FOriginalGeometry& FOriginalGeometry::ComputeVertexNormals()
	{
		Normals.Init(FVector3f::ZeroVector, Positions.Num());

		for (int32 Triangle = 0; Triangle < TriangleCount(); ++Triangle)
		{
			const int32 A = Corner(Triangle, 0);
			const int32 B = Corner(Triangle, 1);
			const int32 C = Corner(Triangle, 2);
			const FVector PositionB = Read(Positions[B]);
			const FVector Face = ThreeMath::Cross(Read(Positions[C]) - PositionB, Read(Positions[A]) - PositionB);

			if (Indices.IsEmpty())
			{
				Normals[A] = Normals[B] = Normals[C] = Store(Face);

				continue;
			}

			// three.js adds each face's normal to the stored, single-precision sum of each corner.
			for (const int32 Vertex : {A, B, C})
			{
				Normals[Vertex] = Store(Read(Normals[Vertex]) + Face);
			}
		}

		for (FVector3f& Normal : Normals)
		{
			Normal = Store(ThreeMath::Normalize(Read(Normal)));
		}

		return *this;
	}

	FOriginalGeometry& FOriginalGeometry::Append(const FOriginalGeometry& Other)
	{
		const int32 Offset = Positions.Num();
		const int32 IndexStart = TriangleCount() * 3;

		if (Indices.IsEmpty())
		{
			for (int32 Index = 0; Index < Offset; ++Index)
			{
				Indices.Add(Index);
			}
		}

		Positions.Append(Other.Positions);
		Normals.Append(Other.Normals);
		TextureCoordinates.Append(Other.TextureCoordinates);

		for (int32 Index = 0; Index < Other.TriangleCount() * 3; ++Index)
		{
			Indices.Add(Offset + (Other.Indices.IsEmpty() ? Index : Other.Indices[Index]));
		}

		for (const FOriginalGroup& Group : Other.Groups)
		{
			Groups.Add({.Start = IndexStart + Group.Start, .Count = Group.Count, .MaterialIndex = Group.MaterialIndex});
		}

		return *this;
	}
}
