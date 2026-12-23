#include "Kernel/SurfaceLayout.h"

#include "DynamicMesh/DynamicMesh3.h"
#include "DynamicMesh/DynamicMeshAttributeSet.h"

#include "StageSpace.h"

namespace Perihelion::SurfaceLayout
{
	namespace
	{
		/**
		 * The cosine of 45°, the steepest a triangle of a round piece may face along its axis and still be laid out as
		 * its side: beyond it, it is a cap's.
		 */
		constexpr double CapCosine = 0.70710678118654752;

		/**
		 * A triangle's coordinates in both layers.
		 */
		struct FCorners
		{
			/**
			 * Each corner's in the metres layer: metres along the surface.
			 */
			FVector2f Metres[3];

			/**
			 * Each corner's in the piece layer: 0 to 1 over the face or the piece.
			 */
			FVector2f Piece[3];
		};

		/**
		 * Writes both layers of a mesh, triangle by triangle: a corner of a chart shares its element with every corner
		 * of the same vertex in the same chart, so a chart is seamless and a seam falls only between charts.
		 */
		class FLayoutWriter
		{
		public:
			/**
			 * Empties both layers of a mesh, adding them where it has none; the mesh has to outlive the writer.
			 */
			explicit FLayoutWriter(UE::Geometry::FDynamicMesh3& Mesh) : Mesh(Mesh)
			{
				Mesh.EnableAttributes();

				if (Mesh.Attributes()->NumUVLayers() < Layers)
				{
					Mesh.Attributes()->SetNumUVLayers(Layers);
				}

				Mesh.Attributes()->GetUVLayer(MetresLayer)->ClearElements();
				Mesh.Attributes()->GetUVLayer(PieceLayer)->ClearElements();
				Charts.Init(0, Mesh.MaxTriangleID());
			}

			/**
			 * Lays a triangle out in a chart.
			 */
			void Set(const int32 Triangle, const int32 Chart, const FCorners& Corners)
			{
				const UE::Geometry::FIndex3i Vertices = Mesh.GetTriangle(Triangle);
				UE::Geometry::FIndex3i Metres;
				UE::Geometry::FIndex3i Piece;

				for (int32 Corner = 0; Corner < 3; ++Corner)
				{
					const TPair<int32, int32> Key(Vertices[Corner], Chart);
					const TPair<int32, int32>* const Known = Elements.Find(Key);
					const TPair<int32, int32> Pair =
						Known ? *Known : Elements.Add(Key, TPair<int32, int32>(Mesh.Attributes()->GetUVLayer(MetresLayer)->AppendElement(Corners.Metres[Corner]), Mesh.Attributes()->GetUVLayer(PieceLayer)->AppendElement(Corners.Piece[Corner])));
					Metres[Corner] = Pair.Key;
					Piece[Corner] = Pair.Value;
				}

				Mesh.Attributes()->GetUVLayer(MetresLayer)->SetTriangle(Triangle, Metres);
				Mesh.Attributes()->GetUVLayer(PieceLayer)->SetTriangle(Triangle, Piece);
				Charts[Triangle] = Chart;
			}

			/**
			 * Turns over v on the charts that came out mirrored, in both layers.
			 */
			void Unmirror()
			{
				SurfaceLayout::Unmirror(Mesh, MetresLayer, Charts);
				SurfaceLayout::Unmirror(Mesh, PieceLayer, Charts);
			}

		private:
			/**
			 * The mesh laid out.
			 */
			UE::Geometry::FDynamicMesh3& Mesh;

			/**
			 * Each (vertex, chart)'s elements in the metres and the piece layer.
			 */
			TMap<TPair<int32, int32>, TPair<int32, int32>> Elements;

			/**
			 * Each triangle's chart.
			 */
			TArray<int32> Charts;
		};

		/**
		 * The unit axis of an index and a sign.
		 */
		FVector3d Axis(const int32 Index, const double Sign)
		{
			FVector3d Direction = FVector3d::ZeroVector;
			Direction[Index] = Sign;

			return Direction;
		}

		/**
		 * The angle of a point about the z axis, from 0 to 2π, on the branch past 2π where a triangle's corners
		 * straddle the seam at 0 (`bPastSeam`), so a triangle's angles never jump by a turn.
		 */
		double AngleAbout(const double Angle, const bool bPastSeam)
		{
			const double Wrapped = Angle < 0.0 ? Angle + UE_DOUBLE_TWO_PI : Angle;

			return bPastSeam && Wrapped < UE_DOUBLE_PI ? Wrapped + UE_DOUBLE_TWO_PI : Wrapped;
		}

		/**
		 * Whether three angles straddle the seam at 0 once each is taken from 0 to 2π.
		 */
		bool StraddlesSeam(const double A, const double B, const double C)
		{
			/**
			 * An angle of -π to π as the same one of 0 to 2π.
			 */
			const auto Wrapped = [](const double Angle) {
				return Angle < 0.0 ? Angle + UE_DOUBLE_TWO_PI : Angle;
			};

			return FMath::Max3(Wrapped(A), Wrapped(B), Wrapped(C)) - FMath::Min3(Wrapped(A), Wrapped(B), Wrapped(C)) > UE_DOUBLE_PI;
		}

		/**
		 * A flat face's corners: metres along a u axis and v = u × n, and 0 to 1 over the face's extent along each.
		 */
		FCorners Flat(const FVector3d (&Points)[3], const FVector3d& U, const FVector3d& Normal, const FVector2d& Extent)
		{
			const FVector3d V = U.Cross(Normal);
			FCorners Corners;

			for (int32 Corner = 0; Corner < 3; ++Corner)
			{
				const FVector2d Along(Points[Corner].Dot(U), Points[Corner].Dot(V));
				Corners.Metres[Corner] = FVector2f(Along / StageSpace::CentimetresPerMetre);
				Corners.Piece[Corner] = FVector2f(FVector2d(Extent.X > 0.0 ? Along.X / Extent.X : 0.0, Extent.Y > 0.0 ? Along.Y / Extent.Y : 0.0) + FVector2d(0.5));
			}

			return Corners;
		}

		/**
		 * A triangle's corners.
		 */
		void CornersOf(const UE::Geometry::FDynamicMesh3& Mesh, const int32 Triangle, FVector3d (&Points)[3])
		{
			const UE::Geometry::FIndex3i Vertices = Mesh.GetTriangle(Triangle);

			for (int32 Corner = 0; Corner < 3; ++Corner)
			{
				Points[Corner] = Mesh.GetVertex(Vertices[Corner]);
			}
		}

		/**
		 * The length along a profile at each of its points.
		 */
		TArray<double> LengthsAlong(const TConstArrayView<FVector2d> Profile)
		{
			TArray<double> Lengths;
			Lengths.Reserve(Profile.Num());

			for (int32 Index = 0; Index < Profile.Num(); ++Index)
			{
				Lengths.Add(Index == 0 ? 0.0 : Lengths.Last() + FVector2d::Distance(Profile[Index - 1], Profile[Index]));
			}

			return Lengths;
		}

		/**
		 * The length along a profile at the profile point closest to a point of a piece revolved from it.
		 */
		double LengthAt(const FVector3d& Point, const TConstArrayView<FVector2d> Profile, const TConstArrayView<double> Lengths)
		{
			const FVector2d Section(FVector2d(Point.X, Point.Y).Size(), Point.Z);
			int32 Closest = 0;

			for (int32 Index = 1; Index < Profile.Num(); ++Index)
			{
				Closest = FVector2d::DistSquared(Profile[Index], Section) < FVector2d::DistSquared(Profile[Closest], Section) ? Index : Closest;
			}

			return Lengths[Closest];
		}

		/**
		 * The edge of a closed outline a point lies on, by the outline's point it starts from: the nearest.
		 */
		int32 NearestEdge(const FVector2d& Point, const TConstArrayView<FVector2d> Outline)
		{
			int32 Nearest = 0;
			double Least = TNumericLimits<double>::Max();

			for (int32 Edge = 0; Edge < Outline.Num(); ++Edge)
			{
				const FVector2d From = Outline[Edge];
				const FVector2d Span = Outline[(Edge + 1) % Outline.Num()] - From;
				const double Along = FMath::Clamp((Point - From).Dot(Span) / FMath::Max(Span.SquaredLength(), UE_DOUBLE_SMALL_NUMBER), 0.0, 1.0);

				if (const double Distance = FVector2d::DistSquared(Point, From + Along * Span); Distance < Least)
				{
					Least = Distance;
					Nearest = Edge;
				}
			}

			return Nearest;
		}
	}

	void LayOutBox(UE::Geometry::FDynamicMesh3& Mesh, const FVector3d& Size)
	{
		FLayoutWriter Writer(Mesh);

		for (const int32 Triangle : Mesh.TriangleIndicesItr())
		{
			const FVector3d Normal = Mesh.GetTriNormal(Triangle);
			const int32 Facing = FMath::Abs(Normal.X) >= FMath::Abs(Normal.Y) && FMath::Abs(Normal.X) >= FMath::Abs(Normal.Z) ? 0 : (FMath::Abs(Normal.Y) >= FMath::Abs(Normal.Z) ? 1 : 2);
			const FVector3d Face = Axis(Facing, FMath::Sign(Normal[Facing]));
			const int32 First = (Facing + 1) % 3;
			const int32 Second = (Facing + 2) % 3;
			const int32 Long = Size[Second] > Size[First] ? Second : First;

			// A face's piece layout runs u across and v down, as a screen reads: across the plan's x on the top and
			// bottom, else along the horizontal (y × n), with v = u × n then pointing down.
			const FVector3d Across = Facing == 1 ? FVector3d::UnitX() : FVector3d::UnitY().Cross(Face);
			const FVector3d Down = Across.Cross(Face);
			const FVector3d Along = Axis(Long, 1.0);
			const FVector3d AlongV = Along.Cross(Face);
			FVector3d Points[3];
			CornersOf(Mesh, Triangle, Points);

			const FCorners Metres = Flat(Points, Along, Face, FVector2d(FMath::Abs(Size.Dot(Along)), FMath::Abs(Size.Dot(AlongV))));
			const FCorners Piece = Flat(Points, Across, Face, FVector2d(FMath::Abs(Size.Dot(Across)), FMath::Abs(Size.Dot(Down))));
			FCorners Corners;

			for (int32 Corner = 0; Corner < 3; ++Corner)
			{
				Corners.Metres[Corner] = Metres.Metres[Corner];
				Corners.Piece[Corner] = Piece.Piece[Corner];
			}

			Writer.Set(Triangle, Facing * 2 + (Normal[Facing] > 0.0 ? 1 : 0), Corners);
		}
	}

	void LayOutRevolved(UE::Geometry::FDynamicMesh3& Mesh, const TConstArrayView<FVector2d> Profile)
	{
		const TArray<double> Lengths = LengthsAlong(Profile);
		const double Length = FMath::Max(Lengths.Last(), UE_DOUBLE_SMALL_NUMBER);
		double Radius = UE_DOUBLE_SMALL_NUMBER;

		for (const FVector2d& Point : Profile)
		{
			Radius = FMath::Max(Radius, Point.X);
		}

		FLayoutWriter Writer(Mesh);

		for (const int32 Triangle : Mesh.TriangleIndicesItr())
		{
			const FVector3d Normal = Mesh.GetTriNormal(Triangle);
			FVector3d Points[3];
			CornersOf(Mesh, Triangle, Points);

			if (FMath::Abs(Normal.Z) > CapCosine)
			{
				const FVector3d Face(0.0, 0.0, FMath::Sign(Normal.Z));
				Writer.Set(Triangle, Normal.Z > 0.0 ? 0 : 1, Flat(Points, FVector3d::UnitX(), Face, FVector2d(2.0 * Radius)));
				continue;
			}

			const bool bPastSeam = StraddlesSeam(FMath::Atan2(Points[0].Y, Points[0].X), FMath::Atan2(Points[1].Y, Points[1].X), FMath::Atan2(Points[2].Y, Points[2].X));
			FCorners Corners;

			for (int32 Corner = 0; Corner < 3; ++Corner)
			{
				const double Angle = AngleAbout(FMath::Atan2(Points[Corner].Y, Points[Corner].X), bPastSeam);
				const double Along = LengthAt(Points[Corner], Profile, Lengths);
				const double Around = Angle * FVector2d(Points[Corner].X, Points[Corner].Y).Size();

				Corners.Metres[Corner] = FVector2f(FVector2d(Along, Around) / StageSpace::CentimetresPerMetre);
				Corners.Piece[Corner] = FVector2f(Along / Length, Angle / UE_DOUBLE_TWO_PI);
			}

			Writer.Set(Triangle, bPastSeam ? 3 : 2, Corners);
		}

		Writer.Unmirror();
	}

	void LayOutExtruded(UE::Geometry::FDynamicMesh3& Mesh, const TConstArrayView<FVector2d> Outline, const double From, const double Whole)
	{
		TArray<double> Lengths = {0.0};
		FBox2d Section(ForceInit);

		for (int32 Point = 0; Point < Outline.Num(); ++Point)
		{
			Lengths.Add(Lengths.Last() + FVector2d::Distance(Outline[Point], Outline[(Point + 1) % Outline.Num()]));
			Section += Outline[Point];
		}

		const double Length = FMath::Max(Whole, UE_DOUBLE_SMALL_NUMBER);
		FLayoutWriter Writer(Mesh);

		for (const int32 Triangle : Mesh.TriangleIndicesItr())
		{
			const FVector3d Normal = Mesh.GetTriNormal(Triangle);
			FVector3d Points[3];
			CornersOf(Mesh, Triangle, Points);

			if (FMath::Abs(Normal.Z) > CapCosine)
			{
				const FVector3d Face(0.0, 0.0, FMath::Sign(Normal.Z));
				Writer.Set(Triangle, Normal.Z > 0.0 ? 0 : 1, Flat(Points, FVector3d::UnitX(), Face, Section.GetSize()));
				continue;
			}

			const FVector3d Middle = (Points[0] + Points[1] + Points[2]) / 3.0;
			const int32 Edge = NearestEdge(FVector2d(Middle.X, Middle.Y), Outline);
			FCorners Corners;

			for (int32 Corner = 0; Corner < 3; ++Corner)
			{
				const double Round = Lengths[Edge] + FVector2d::Distance(Outline[Edge], FVector2d(Points[Corner].X, Points[Corner].Y));
				Corners.Metres[Corner] = FVector2f(FVector2d(From + Points[Corner].Z, Round) / StageSpace::CentimetresPerMetre);
				Corners.Piece[Corner] = FVector2f((From + Points[Corner].Z) / Length, Round / Lengths.Last());
			}

			// A chart of its own for each face of the outline, so the way round starts anew nowhere but at the seam.
			Writer.Set(Triangle, 2 + Edge, Corners);
		}

		Writer.Unmirror();
	}

	void LayOutTorus(UE::Geometry::FDynamicMesh3& Mesh, const double Radius, const double TubeRadius)
	{
		FLayoutWriter Writer(Mesh);

		for (const int32 Triangle : Mesh.TriangleIndicesItr())
		{
			FVector3d Points[3];
			CornersOf(Mesh, Triangle, Points);

			double Around[3];
			double Tube[3];

			for (int32 Corner = 0; Corner < 3; ++Corner)
			{
				Around[Corner] = FMath::Atan2(Points[Corner].Y, Points[Corner].X);
				Tube[Corner] = FMath::Atan2(Points[Corner].Z, FVector2d(Points[Corner].X, Points[Corner].Y).Size() - Radius);
			}

			const bool bAroundPastSeam = StraddlesSeam(Around[0], Around[1], Around[2]);
			const bool bTubePastSeam = StraddlesSeam(Tube[0], Tube[1], Tube[2]);
			FCorners Corners;

			for (int32 Corner = 0; Corner < 3; ++Corner)
			{
				const double Ring = AngleAbout(Around[Corner], bAroundPastSeam);
				const double Section = AngleAbout(Tube[Corner], bTubePastSeam);

				Corners.Metres[Corner] = FVector2f(FVector2d(Ring * Radius, Section * TubeRadius) / StageSpace::CentimetresPerMetre);
				Corners.Piece[Corner] = FVector2f(FVector2d(Ring, Section) / UE_DOUBLE_TWO_PI);
			}

			Writer.Set(Triangle, (bAroundPastSeam ? 1 : 0) + (bTubePastSeam ? 2 : 0), Corners);
		}

		Writer.Unmirror();
	}

	bool IsMirrored(const UE::Geometry::FDynamicMesh3& Mesh, const int32 Layer, const int32 Triangle)
	{
		const UE::Geometry::FDynamicMeshUVOverlay* const Uvs = Mesh.Attributes()->GetUVLayer(Layer);
		FVector2f Uv[3];
		Uvs->GetTriElements(Triangle, Uv[0], Uv[1], Uv[2]);

		// The engine's tools wind a triangle so that its second edge crossed with its first faces out (`GetTriNormal`);
		// in the plan's right-handed frame, a layout read the right way round from outside then winds its texture
		// coordinates the same way round, so their signed area is positive.
		const double Area = (static_cast<double>(Uv[1].X) - Uv[0].X) * (static_cast<double>(Uv[2].Y) - Uv[0].Y) - (static_cast<double>(Uv[1].Y) - Uv[0].Y) * (static_cast<double>(Uv[2].X) - Uv[0].X);

		return Area < 0.0;
	}

	void Unmirror(UE::Geometry::FDynamicMesh3& Mesh, const int32 Layer, const TConstArrayView<int32> ChartByTriangle)
	{
		TMap<int32, double> MirroredArea;

		for (const int32 Triangle : Mesh.TriangleIndicesItr())
		{
			MirroredArea.FindOrAdd(ChartByTriangle[Triangle]) += (IsMirrored(Mesh, Layer, Triangle) ? 1.0 : -1.0) * Mesh.GetTriArea(Triangle);
		}

		UE::Geometry::FDynamicMeshUVOverlay* const Uvs = Mesh.Attributes()->GetUVLayer(Layer);
		TSet<int32> Turned;

		for (const int32 Triangle : Mesh.TriangleIndicesItr())
		{
			if (MirroredArea[ChartByTriangle[Triangle]] <= 0.0)
			{
				continue;
			}

			const UE::Geometry::FIndex3i Elements = Uvs->GetTriangle(Triangle);

			for (int32 Corner = 0; Corner < 3; ++Corner)
			{
				bool bAlreadyTurned = false;
				Turned.Add(Elements[Corner], &bAlreadyTurned);

				if (!bAlreadyTurned)
				{
					const FVector2f Uv = Uvs->GetElement(Elements[Corner]);
					Uvs->SetElement(Elements[Corner], FVector2f(Uv.X, 1.0f - Uv.Y));
				}
			}
		}
	}
}
