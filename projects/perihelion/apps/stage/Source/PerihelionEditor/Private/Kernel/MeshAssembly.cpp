#include "Kernel/MeshAssembly.h"

#include "Kernel/OriginalMeshDescription.h"
#include "Kernel/ThreeMath.h"
#include "Kernel/ThreePrimitives.h"

namespace Perihelion
{
	namespace
	{
		/** Turns a piece about x, then y, then z, and moves it, as the original's `add` does: every call, even with a zero angle, since three.js normalises the normals again on each. */
		void Place(FOriginalGeometry& Piece, const FVector& Position, const FVector& Rotation)
		{
			Piece.RotateX(Rotation.X).RotateY(Rotation.Y).RotateZ(Rotation.Z).Translate(Position);
		}
	}

	FMeshAssembly::FMeshAssembly(const FTessellation& InTessellation) : Tessellation(InTessellation)
	{
	}

	void FMeshAssembly::Add(FOriginalGeometry Piece, const EFinish Finish, const FVector& Position, const FVector& Rotation)
	{
		Place(Piece, Position, Rotation);
		Piece.Groups = {{.Start = 0, .Count = Piece.TriangleCount() * 3, .MaterialIndex = static_cast<int32>(Finish)}};

		const int32 FirstVertex = Merged.VertexCount();
		Merged.Append(Piece);
		FinishIds.AddUninitialized(Merged.VertexCount() - FirstVertex);

		for (int32 Vertex = FirstVertex; Vertex < Merged.VertexCount(); ++Vertex)
		{
			FinishIds[Vertex] = static_cast<uint8>(Finish);
		}
	}

	void FMeshAssembly::Pad(const FVector& Position, const FVector& Size, const double Radius, const EFinish Finish, const int32 Steps)
	{
		Add(Radius != 0.0 ? ThreePrimitives::Bevel(Size.X, Size.Y, Size.Z, Radius, Tessellation.BevelSteps(Steps)) : ThreePrimitives::Box(Size.X, Size.Y, Size.Z), Finish, Position);
	}

	void FMeshAssembly::Drum(const FVector& Position, const double Radius, const double Height, const EFinish Finish, const double RotationX, const int32 Segments)
	{
		Add(ThreePrimitives::Cylinder(Radius, Radius, Height, Tessellation.Radial(Segments)), Finish, Position, FVector(RotationX, 0.0, 0.0));
	}

	void FMeshAssembly::Rod(const FVector& From, const FVector& To, const double Radius, const EFinish Finish, const int32 Segments)
	{
		const FVector Span = To - From;
		const FVector Centre(From.X + (To.X - From.X) * 0.5, From.Y + (To.Y - From.Y) * 0.5, From.Z + (To.Z - From.Z) * 0.5);
		const double Length = FMath::Sqrt(Span.X * Span.X + Span.Y * Span.Y + Span.Z * Span.Z);
		const FQuat Turn = ThreeMath::FromUnitVectors(FVector(0.0, 1.0, 0.0), ThreeMath::Normalize(Span));

		FOriginalGeometry Piece = ThreePrimitives::Cylinder(Radius, Radius, Length, Tessellation.Radial(Segments), 1, true);
		Piece.ApplyQuaternion(Turn);
		Add(MoveTemp(Piece), Finish, Centre);
	}

	void FMeshAssembly::Append(const FMeshAssembly& Other, const FVector& Position, const FVector& Rotation)
	{
		FOriginalGeometry Pieces = Other.Merged;
		Place(Pieces, Position, Rotation);
		Merged.Append(Pieces);
		FinishIds.Append(Other.FinishIds);
	}

	const FOriginalGeometry& FMeshAssembly::Geometry() const
	{
		return Merged;
	}

	const FTessellation& FMeshAssembly::GetTessellation() const
	{
		return Tessellation;
	}

	FMeshDescription FMeshAssembly::Done() const
	{
		TArray<FName> Slots;
		TArray<FVector2f> FinishChannel;

		for (int32 Finish = 0; Finish < FinishCount; ++Finish)
		{
			Slots.Add(FinishName(static_cast<EFinish>(Finish)));
		}

		for (const uint8 FinishId : FinishIds)
		{
			FinishChannel.Add(FVector2f(FinishId, 0.0f));
		}

		const TConstArrayView<FVector2f> ExtraChannels[] = {FinishChannel};
		TValueOrError<FMeshDescription, FString> Built = OriginalMeshDescription::Build(Merged, Slots, ExtraChannels);
		checkf(Built.HasValue(), TEXT("%s"), *Built.GetError());

		return Built.StealValue();
	}
}
