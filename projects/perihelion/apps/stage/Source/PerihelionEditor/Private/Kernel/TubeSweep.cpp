#include "Kernel/TubeSweep.h"

#include "DynamicMesh/DynamicMeshAttributeSet.h"

#include "Kernel/SurfaceLayout.h"
#include "StageSpace.h"

namespace Perihelion::TubeSweep
{
	using UE::Geometry::FIndex3i;

	namespace
	{
		/**
		 * A ring's frame, in the space of the line it is swept along.
		 */
		struct FRing
		{
			/**
			 * Where it is.
			 */
			FVector3d Centre;

			/**
			 * The line's direction there.
			 */
			FVector3d Tangent;

			/**
			 * The direction its first side points, square to the line.
			 */
			FVector3d Normal;

			/**
			 * How far along the line it is.
			 */
			double Along = 0.0;
		};

		/**
		 * The rings along a line, each frame turned from the one before by the least rotation (Wang, Jüttler, Zheng and
		 * Liu's double reflection).
		 */
		TArray<FRing> RingsAlong(const TConstArrayView<FVector3d> Line)
		{
			TArray<FRing> Rings;
			Rings.SetNum(Line.Num());

			for (int32 Index = 0; Index < Line.Num(); ++Index)
			{
				const FVector3d Before = Line[FMath::Max(Index - 1, 0)];
				const FVector3d After = Line[FMath::Min(Index + 1, Line.Num() - 1)];
				Rings[Index].Centre = Line[Index];
				Rings[Index].Tangent = (After - Before).GetSafeNormal();
				Rings[Index].Along = Index == 0 ? 0.0 : Rings[Index - 1].Along + FVector3d::Distance(Line[Index - 1], Line[Index]);
			}

			const FVector3d First = Rings[0].Tangent;
			const FVector3d Slants = First.GetAbs();
			// The axis the line runs along the least.
			FVector3d Least = Slants.X < Slants.Y ? FVector3d::UnitX() : FVector3d::UnitY();

			if (Slants.Z <= FMath::Min(Slants.X, Slants.Y))
			{
				Least = FVector3d::UnitZ();
			}

			Rings[0].Normal = First.Cross(Least).GetSafeNormal();

			for (int32 Index = 0; Index + 1 < Rings.Num(); ++Index)
			{
				const FVector3d Step = Rings[Index + 1].Centre - Rings[Index].Centre;
				const double StepSquared = Step.SizeSquared();

				if (StepSquared <= UE_DOUBLE_SMALL_NUMBER)
				{
					Rings[Index + 1].Normal = Rings[Index].Normal;
					continue;
				}

				const FVector3d Reflected = Rings[Index].Normal - (2.0 / StepSquared) * Step.Dot(Rings[Index].Normal) * Step;
				const FVector3d ReflectedTangent = Rings[Index].Tangent - (2.0 / StepSquared) * Step.Dot(Rings[Index].Tangent) * Step;
				const FVector3d Second = Rings[Index + 1].Tangent - ReflectedTangent;
				const double SecondSquared = Second.SizeSquared();
				const FVector3d Turned = SecondSquared > UE_DOUBLE_SMALL_NUMBER ? Reflected - (2.0 / SecondSquared) * Second.Dot(Reflected) * Second : Reflected;

				// The reflections keep the normal square to the tangent; rounding is taken out so it stays so along any
				// length.
				Rings[Index + 1].Normal = (Turned - Turned.Dot(Rings[Index + 1].Tangent) * Rings[Index + 1].Tangent).GetSafeNormal();
			}

			return Rings;
		}

		/**
		 * A tube as its side and its caps are added to it.
		 */
		class FTube
		{
		public:
			/**
			 * An empty tube of a radius, a number of sides and a material.
			 */
			FTube(const double InRadius, const int32 InSides, const int32 InMaterial) : Radius(InRadius), Sides(InSides), Material(InMaterial)
			{
				Mesh.EnableTriangleGroups(0);
				Mesh.EnableAttributes();
				Mesh.Attributes()->SetNumUVLayers(SurfaceLayout::Layers);
				Mesh.Attributes()->EnableMaterialID();
			}

			/**
			 * Adds the side: a vertex and a normal per ring and side, the texture coordinates once more at the seam,
			 * where v comes round to the full circumference. It goes first, since the caps stand on its vertices.
			 */
			void AddSide(const TConstArrayView<FRing> Rings)
			{
				const double Length = FMath::Max(Rings.Last().Along, UE_DOUBLE_SMALL_NUMBER);
				const double Circumference = UE_DOUBLE_TWO_PI * Radius;

				for (const FRing& Ring : Rings)
				{
					const FVector3d Binormal = Ring.Tangent.Cross(Ring.Normal);

					for (int32 Side = 0; Side <= Sides; ++Side)
					{
						const double Angle = UE_DOUBLE_TWO_PI * Side / Sides;
						const FVector3d Out = FMath::Cos(Angle) * Ring.Normal + FMath::Sin(Angle) * Binormal;

						if (Side < Sides)
						{
							Mesh.AppendVertex(Ring.Centre + Radius * Out);
							Normals().AppendElement(FVector3f(Out));
						}

						Metres().AppendElement(FVector2f(FVector2d(Ring.Along, Circumference * Side / Sides) / StageSpace::CentimetresPerMetre));
						Piece().AppendElement(FVector2f(Ring.Along / Length, static_cast<double>(Side) / Sides));
					}
				}

				for (int32 Index = 0; Index + 1 < Rings.Num(); ++Index)
				{
					for (int32 Side = 0; Side < Sides; ++Side)
					{
						const int32 Next = (Side + 1) % Sides;
						const FIndex3i Quad(Index * Sides + Side, Index * Sides + Next, (Index + 1) * Sides + Side);
						const int32 Far = (Index + 1) * Sides + Next;
						const int32 UvRow = Index * (Sides + 1);
						const int32 UvNextRow = (Index + 1) * (Sides + 1);

						// The engine's tools face a triangle along its second edge crossed with its first: these face
						// out of the tube.
						AddTriangle(FIndex3i(Quad.A, Quad.C, Quad.B), FIndex3i(Quad.A, Quad.C, Quad.B), FIndex3i(UvRow + Side, UvNextRow + Side, UvRow + Side + 1), 0);
						AddTriangle(FIndex3i(Quad.B, Quad.C, Far), FIndex3i(Quad.B, Quad.C, Far), FIndex3i(UvRow + Side + 1, UvNextRow + Side, UvNextRow + Side + 1), 0);
					}
				}
			}

			/**
			 * Adds the cap on the first or the last ring: a centre and that ring, flat, facing back along the line at
			 * the start and on along it at the end.
			 */
			void AddCap(const TConstArrayView<FRing> Rings, const bool bIsStart)
			{
				const int32 End = bIsStart ? 0 : Rings.Num() - 1;
				const FRing& Ring = Rings[End];
				const FVector3d Face = bIsStart ? -Ring.Tangent : Ring.Tangent;
				const FVector3d U = Ring.Normal;
				const FVector3d V = U.Cross(Face);
				const int32 Centre = Mesh.AppendVertex(Ring.Centre);

				// An overlay's element belongs to one vertex: the cap's normal is given once per corner.
				const int32 CentreNormal = Normals().AppendElement(FVector3f(Face));
				const int32 CentreUv = Metres().AppendElement(FVector2f::ZeroVector);
				Piece().AppendElement(FVector2f(0.5f, 0.5f));

				for (int32 Side = 0; Side < Sides; ++Side)
				{
					const FVector3d Offset = Mesh.GetVertex(End * Sides + Side) - Ring.Centre;
					Normals().AppendElement(FVector3f(Face));
					Metres().AppendElement(FVector2f(FVector2d(Offset.Dot(U), Offset.Dot(V)) / StageSpace::CentimetresPerMetre));
					Piece().AppendElement(FVector2f(FVector2d(Offset.Dot(U), Offset.Dot(V)) / (2.0 * Radius) + FVector2d(0.5)));
				}

				for (int32 Side = 0; Side < Sides; ++Side)
				{
					const int32 Next = (Side + 1) % Sides;
					const int32 Second = bIsStart ? Side : Next;
					const int32 Third = bIsStart ? Next : Side;

					AddTriangle(FIndex3i(Centre, End * Sides + Second, End * Sides + Third), FIndex3i(CentreNormal, CentreNormal + 1 + Second, CentreNormal + 1 + Third), FIndex3i(CentreUv, CentreUv + 1 + Second, CentreUv + 1 + Third), bIsStart ? 1 : 2);
				}
			}

			/**
			 * Takes the finished mesh out, its texture coordinates the right way round in every chart.
			 */
			UE::Geometry::FDynamicMesh3 Take()
			{
				SurfaceLayout::Unmirror(Mesh, SurfaceLayout::MetresLayer, Charts);
				SurfaceLayout::Unmirror(Mesh, SurfaceLayout::PieceLayer, Charts);

				return MoveTemp(Mesh);
			}

		private:
			/**
			 * The mesh's normals.
			 */
			UE::Geometry::FDynamicMeshNormalOverlay& Normals()
			{
				return *Mesh.Attributes()->PrimaryNormals();
			}

			/**
			 * The texture coordinates that count metres.
			 */
			UE::Geometry::FDynamicMeshUVOverlay& Metres()
			{
				return *Mesh.Attributes()->GetUVLayer(SurfaceLayout::MetresLayer);
			}

			/**
			 * The texture coordinates that run from 0 to 1 over the piece.
			 */
			UE::Geometry::FDynamicMeshUVOverlay& Piece()
			{
				return *Mesh.Attributes()->GetUVLayer(SurfaceLayout::PieceLayer);
			}

			/**
			 * Adds a triangle by its vertices, its normals and its texture coordinates, which both layers count alike,
			 * in a chart: 0 the side, 1 and 2 the caps.
			 */
			void AddTriangle(const FIndex3i& Vertices, const FIndex3i& NormalElements, const FIndex3i& UvElements, const int32 Chart)
			{
				const int32 Triangle = Mesh.AppendTriangle(Vertices, 0);
				Normals().SetTriangle(Triangle, NormalElements);
				Metres().SetTriangle(Triangle, UvElements);
				Piece().SetTriangle(Triangle, UvElements);
				Mesh.Attributes()->GetMaterialID()->SetValue(Triangle, Material);
				Charts.SetNumZeroed(Triangle + 1);
				Charts[Triangle] = Chart;
			}

			/**
			 * The tube's radius, centimetres.
			 */
			double Radius;

			/**
			 * How many sides its ring has.
			 */
			int32 Sides;

			/**
			 * The material id of its triangles.
			 */
			int32 Material;

			/**
			 * The tube so far.
			 */
			UE::Geometry::FDynamicMesh3 Mesh;

			/**
			 * The chart of each triangle.
			 */
			TArray<int32> Charts;
		};
	}

	UE::Geometry::FDynamicMesh3 Sweep(const TConstArrayView<FVector3d> Line, const double Radius, const int32 Sides, const int32 Material)
	{
		check(Line.Num() >= 2 && Sides >= 3);

		const TArray<FRing> Rings = RingsAlong(Line);
		FTube Tube(Radius, Sides, Material);
		Tube.AddSide(Rings);
		Tube.AddCap(Rings, true);
		Tube.AddCap(Rings, false);

		return Tube.Take();
	}
}
