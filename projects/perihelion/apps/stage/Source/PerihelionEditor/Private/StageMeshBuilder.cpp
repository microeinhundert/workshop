#include "StageMeshBuilder.h"

#include "Algo/Reverse.h"

namespace Perihelion
{
	namespace
	{
		/** Centimetres of surface per repeat of the texture coordinates: one metre, as the original's textures tile. */
		constexpr float CentimetresPerTextureRepeat = 100.0f;

		/** The texture coordinates of a corner, projected along the axis its normal is closest to. */
		FVector2f ProjectedTextureCoordinates(const FVector3f& Position, const FVector3f& Normal)
		{
			const FVector3f Magnitude = Normal.GetAbs();

			if (Magnitude.X >= Magnitude.Y && Magnitude.X >= Magnitude.Z)
			{
				return FVector2f(Position.Y, Position.Z) / CentimetresPerTextureRepeat;
			}

			if (Magnitude.Y >= Magnitude.Z)
			{
				return FVector2f(Position.X, Position.Z) / CentimetresPerTextureRepeat;
			}

			return FVector2f(Position.X, Position.Y) / CentimetresPerTextureRepeat;
		}

		/** The unit vector along one of the three axes (0 for X, 1 for Y, 2 for Z), pointing the way of the sign. */
		FVector3f AxisDirection(const int32 Axis, const float Sign)
		{
			FVector3f Direction = FVector3f::ZeroVector;
			Direction[Axis] = Sign;

			return Direction;
		}
	}

	const FName FStageMeshBuilder::SurfaceSlot = TEXT("Surface");

	FStageMeshBuilder::FStageMeshBuilder() : Attributes(Description)
	{
		Attributes.Register();
		Attributes.GetVertexInstanceUVs().SetNumChannels(1);

		SurfaceGroup = Description.CreatePolygonGroup();
		Attributes.GetPolygonGroupMaterialSlotNames()[SurfaceGroup] = SurfaceSlot;
	}

	void FStageMeshBuilder::AppendBevelledBox(const FVector3f& Centre, const FVector3f& HalfSize, const float Bevel)
	{
		const FVector3f Inner = HalfSize - FVector3f(Bevel);
		const TArray<float> Signs = {-1.0f, 1.0f};

		// The corner of a face nearest the box corner of the given signs: on the face's own axis it reaches the full half size, on the other two the bevel cuts it back.
		const auto CornerOnFace = [&](const int32 Axis, const FVector3f& CornerSigns) {
			FVector3f Corner = CornerSigns * Inner;
			Corner[Axis] = CornerSigns[Axis] * HalfSize[Axis];

			return Centre + Corner;
		};

		for (int32 Axis = 0; Axis < 3; ++Axis)
		{
			const int32 First = (Axis + 1) % 3;
			const int32 Second = (Axis + 2) % 3;

			for (const float Sign : Signs)
			{
				const FVector3f Toward = AxisDirection(Axis, Sign);
				const FVector3f FirstAxis = AxisDirection(First, 1.0f);
				const FVector3f SecondAxis = AxisDirection(Second, 1.0f);

				AppendFlatPolygon(
					{
						CornerOnFace(Axis, Toward - FirstAxis - SecondAxis),
						CornerOnFace(Axis, Toward + FirstAxis - SecondAxis),
						CornerOnFace(Axis, Toward + FirstAxis + SecondAxis),
						CornerOnFace(Axis, Toward - FirstAxis + SecondAxis),
					},
					Toward);

				// The bevel along the edge where this face meets the face of the next axis, which runs along the remaining axis.
				for (const float FirstSign : Signs)
				{
					const FVector3f EdgeSigns = Toward + AxisDirection(First, FirstSign);

					AppendFlatPolygon(
						{
							CornerOnFace(Axis, EdgeSigns - SecondAxis),
							CornerOnFace(Axis, EdgeSigns + SecondAxis),
							CornerOnFace(First, EdgeSigns + SecondAxis),
							CornerOnFace(First, EdgeSigns - SecondAxis),
						},
						EdgeSigns.GetSafeNormal());
				}
			}
		}

		for (const float X : Signs)
		{
			for (const float Y : Signs)
			{
				for (const float Z : Signs)
				{
					const FVector3f CornerSigns(X, Y, Z);

					AppendFlatPolygon({CornerOnFace(0, CornerSigns), CornerOnFace(1, CornerSigns), CornerOnFace(2, CornerSigns)}, CornerSigns.GetSafeNormal());
				}
			}
		}
	}

	void FStageMeshBuilder::AppendTube(const FVector3f& Start, const FVector3f& End, const float Radius, const int32 Segments)
	{
		const FVector3f Direction = (End - Start).GetSafeNormal();
		FVector3f Across;
		FVector3f Around;
		Direction.FindBestAxisVectors(Across, Around);

		TArray<FVector3f> Radials;
		Radials.Reserve(Segments);

		for (int32 Segment = 0; Segment < Segments; ++Segment)
		{
			const float Angle = UE_TWO_PI * static_cast<float>(Segment) / static_cast<float>(Segments);

			Radials.Add(Across * FMath::Cos(Angle) + Around * FMath::Sin(Angle));
		}

		TArray<FVector3f> StartCap;
		TArray<FVector3f> EndCap;

		for (int32 Segment = 0; Segment < Segments; ++Segment)
		{
			const FVector3f& Radial = Radials[Segment];
			const FVector3f& NextRadial = Radials[(Segment + 1) % Segments];

			AppendPolygon({Start + Radial * Radius, Start + NextRadial * Radius, End + NextRadial * Radius, End + Radial * Radius}, {Radial, NextRadial, NextRadial, Radial});

			StartCap.Add(Start + Radial * Radius);
			EndCap.Add(End + Radial * Radius);
		}

		AppendFlatPolygon(MoveTemp(StartCap), -Direction);
		AppendFlatPolygon(MoveTemp(EndCap), Direction);
	}

	const FMeshDescription& FStageMeshBuilder::GetDescription() const
	{
		return Description;
	}

	void FStageMeshBuilder::AppendPolygon(TArray<FVector3f> Positions, TArray<FVector3f> Normals)
	{
		FVector3f Outward = FVector3f::ZeroVector;

		for (const FVector3f& Normal : Normals)
		{
			Outward += Normal;
		}

		// Unreal winds a front face counter-clockwise in its left-handed space, so its face normal is the cross product taken in reverse (StaticMeshOperations.cpp, ComputeTriangleTangentsAndNormals).
		const FVector3f FaceNormal = FVector3f::CrossProduct(Positions[2] - Positions[0], Positions[1] - Positions[0]);

		if (FVector3f::DotProduct(FaceNormal, Outward) < 0.0f)
		{
			Algo::Reverse(Positions);
			Algo::Reverse(Normals);
		}

		TArray<FVertexInstanceID> Corners;
		Corners.Reserve(Positions.Num());

		for (int32 Corner = 0; Corner < Positions.Num(); ++Corner)
		{
			const FVertexInstanceID Instance = Description.CreateVertexInstance(FindOrAddVertex(Positions[Corner]));

			Attributes.GetVertexInstanceNormals()[Instance] = Normals[Corner];
			Attributes.GetVertexInstanceUVs().Set(Instance, 0, ProjectedTextureCoordinates(Positions[Corner], Normals[Corner]));
			Corners.Add(Instance);
		}

		Description.CreatePolygon(SurfaceGroup, Corners);
	}

	void FStageMeshBuilder::AppendFlatPolygon(TArray<FVector3f> Positions, const FVector3f& Normal)
	{
		TArray<FVector3f> Normals;
		Normals.Init(Normal, Positions.Num());

		AppendPolygon(MoveTemp(Positions), MoveTemp(Normals));
	}

	FVertexID FStageMeshBuilder::FindOrAddVertex(const FVector3f& Position)
	{
		if (const FVertexID* const Existing = VertexAtPosition.Find(Position))
		{
			return *Existing;
		}

		const FVertexID Vertex = Description.CreateVertex();
		Attributes.GetVertexPositions()[Vertex] = Position;
		VertexAtPosition.Add(Position, Vertex);

		return Vertex;
	}
}
