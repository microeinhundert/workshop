#include "Kernel/ThreePrimitives.h"

#include "Algo/Reverse.h"

#include "Kernel/CatmullRomCurve3.h"
#include "Kernel/Earcut.h"
#include "Kernel/Shape2d.h"
#include "Kernel/ThreeMath.h"

namespace Perihelion::ThreePrimitives
{
	namespace
	{
		/** A geometry under construction: three.js's plain arrays, in double precision until `Finish` stores them as its buffer attributes do. */
		struct FBuilder
		{
			TArray<FVector> Positions;
			TArray<FVector> Normals;
			TArray<FVector2D> TextureCoordinates;
			TArray<int32> Indices;
			TArray<FOriginalGroup> Groups;

			int32 AddVertex(const FVector& Position, const FVector& Normal, const FVector2D& TextureCoordinate)
			{
				Positions.Add(Position);
				Normals.Add(Normal);
				TextureCoordinates.Add(TextureCoordinate);

				return Positions.Num() - 1;
			}

			void AddTriangle(const int32 A, const int32 B, const int32 C)
			{
				Indices.Append({A, B, C});
			}

			FOriginalGeometry Finish() const
			{
				FOriginalGeometry Geometry;
				Geometry.Positions.Reserve(Positions.Num());
				Geometry.Normals.Reserve(Normals.Num());
				Geometry.TextureCoordinates.Reserve(TextureCoordinates.Num());

				for (const FVector& Position : Positions)
				{
					Geometry.Positions.Add(FVector3f(Position));
				}
				for (const FVector& Normal : Normals)
				{
					Geometry.Normals.Add(FVector3f(Normal));
				}
				for (const FVector2D& TextureCoordinate : TextureCoordinates)
				{
					Geometry.TextureCoordinates.Add(FVector2f(TextureCoordinate));
				}

				Geometry.Indices = Indices;
				Geometry.Groups = Groups;

				return Geometry;
			}
		};

		/** `Math.sign`, keeping a zero's sign. */
		double Sign(const double Value)
		{
			return Value > 0.0 ? 1.0 : Value < 0.0 ? -1.0 : Value;
		}

		/** One face of `BoxGeometry`: three.js's `buildPlane`, with the axes as indices 0 to 2. */
		void BuildPlane(FBuilder& Builder, int32& GroupStart, const int32 U, const int32 V, const int32 W, const double UDirection, const double VDirection, const double Width, const double Height, const double Depth, const int32 GridX, const int32 GridY,
			const int32 MaterialIndex)
		{
			const double SegmentWidth = Width / GridX;
			const double SegmentHeight = Height / GridY;
			const double WidthHalf = Width / 2.0;
			const double HeightHalf = Height / 2.0;
			const double DepthHalf = Depth / 2.0;
			const int32 GridX1 = GridX + 1;
			const int32 GridY1 = GridY + 1;
			const int32 FirstVertex = Builder.Positions.Num();
			int32 Count = 0;

			for (int32 Iy = 0; Iy < GridY1; ++Iy)
			{
				const double Y = Iy * SegmentHeight - HeightHalf;

				for (int32 Ix = 0; Ix < GridX1; ++Ix)
				{
					const double X = Ix * SegmentWidth - WidthHalf;
					FVector Position;
					Position[U] = X * UDirection;
					Position[V] = Y * VDirection;
					Position[W] = DepthHalf;
					FVector Normal = FVector::ZeroVector;
					Normal[W] = Depth > 0.0 ? 1.0 : -1.0;

					Builder.AddVertex(Position, Normal, FVector2D(static_cast<double>(Ix) / GridX, 1.0 - static_cast<double>(Iy) / GridY));
				}
			}

			for (int32 Iy = 0; Iy < GridY; ++Iy)
			{
				for (int32 Ix = 0; Ix < GridX; ++Ix)
				{
					const int32 A = FirstVertex + Ix + GridX1 * Iy;
					const int32 B = FirstVertex + Ix + GridX1 * (Iy + 1);
					const int32 C = FirstVertex + (Ix + 1) + GridX1 * (Iy + 1);
					const int32 D = FirstVertex + (Ix + 1) + GridX1 * Iy;

					Builder.AddTriangle(A, B, D);
					Builder.AddTriangle(B, C, D);
					Count += 6;
				}
			}

			Builder.Groups.Add({.Start = GroupStart, .Count = Count, .MaterialIndex = MaterialIndex});
			GroupStart += Count;
		}

		/** One cap of `CylinderGeometry`: three.js's `generateCap`. */
		void BuildCap(FBuilder& Builder, int32& GroupStart, const bool bIsTop, const double Radius, const double HalfHeight, const int32 RadialSegments, const double ThetaStart, const double ThetaLength)
		{
			const double Side = bIsTop ? 1.0 : -1.0;
			const FVector Normal(0.0, Side, 0.0);
			const int32 CentreStart = Builder.Positions.Num();
			int32 Count = 0;

			for (int32 X = 1; X <= RadialSegments; ++X)
			{
				Builder.AddVertex(FVector(0.0, HalfHeight * Side, 0.0), Normal, FVector2D(0.5, 0.5));
			}

			const int32 RimStart = Builder.Positions.Num();

			for (int32 X = 0; X <= RadialSegments; ++X)
			{
				const double Theta = static_cast<double>(X) / RadialSegments * ThetaLength + ThetaStart;
				const double Cos = FMath::Cos(Theta);
				const double Sin = FMath::Sin(Theta);

				Builder.AddVertex(FVector(Radius * Sin, HalfHeight * Side, Radius * Cos), Normal, FVector2D(Cos * 0.5 + 0.5, Sin * 0.5 * Side + 0.5));
			}

			for (int32 X = 0; X < RadialSegments; ++X)
			{
				const int32 Centre = CentreStart + X;
				const int32 Rim = RimStart + X;

				if (bIsTop)
				{
					Builder.AddTriangle(Rim, Rim + 1, Centre);
				}
				else
				{
					Builder.AddTriangle(Rim + 1, Rim, Centre);
				}

				Count += 3;
			}

			Builder.Groups.Add({.Start = GroupStart, .Count = Count, .MaterialIndex = bIsTop ? 1 : 2});
			GroupStart += Count;
		}

		/** three.js's `CatmullRom` interpolation, which `SplineCurve` uses. */
		double CatmullRom(const double T, const double P0, const double P1, const double P2, const double P3)
		{
			const double V0 = (P2 - P0) * 0.5;
			const double V1 = (P3 - P1) * 0.5;
			const double T2 = T * T;
			const double T3 = T * T2;

			return (2.0 * P1 - 2.0 * P2 + V0 + V1) * T3 + (-3.0 * P1 + 3.0 * P2 - 2.0 * V0 - V1) * T2 + V0 * T + P1;
		}

		/** `ShapeUtils.isClockWise`: whether a contour's signed area is negative. */
		bool IsClockWise(const TArray<FVector2D>& Contour)
		{
			const int32 Count = Contour.Num();
			double Area = 0.0;

			for (int32 P = Count - 1, Q = 0; Q < Count; P = Q++)
			{
				Area += Contour[P].X * Contour[Q].Y - Contour[Q].X * Contour[P].Y;
			}

			return Area * 0.5 < 0.0;
		}

		/** ExtrudeGeometry's `mergeOverlappingPoints`: drops each point too close to the last one kept, the first one included when the last lies on it. */
		void MergeOverlappingPoints(TArray<FVector2D>& Points)
		{
			FVector2D Previous = Points[0];

			for (int32 Index = 1; Index <= Points.Num(); ++Index)
			{
				const int32 Current = Index % Points.Num();
				const FVector2D Point = Points[Current];
				const double Dx = Point.X - Previous.X;
				const double Dy = Point.Y - Previous.Y;
				const double DistanceSquared = Dx * Dx + Dy * Dy;
				const double Scale = FMath::Max(FMath::Max(FMath::Abs(Point.X), FMath::Abs(Point.Y)), FMath::Max(FMath::Abs(Previous.X), FMath::Abs(Previous.Y)));

				if (DistanceSquared <= 10000000000000001e-36 * Scale * Scale)
				{
					Points.RemoveAt(Current);
					--Index;
				}
				else
				{
					Previous = Point;
				}
			}
		}

		/** ExtrudeGeometry's `getBevelVec`: the direction a contour point moves as the bevel grows, scaled so the edges move by one unit. */
		FVector2D BevelVector(const FVector2D& Point, const FVector2D& Previous, const FVector2D& Next)
		{
			constexpr double Epsilon = 2.220446049250313e-16;
			const double PreviousX = Point.X - Previous.X;
			const double PreviousY = Point.Y - Previous.Y;
			const double NextX = Next.X - Point.X;
			const double NextY = Next.Y - Point.Y;
			const double PreviousLengthSquared = PreviousX * PreviousX + PreviousY * PreviousY;
			const double Collinear = PreviousX * NextY - PreviousY * NextX;
			double TranslationX = 0.0;
			double TranslationY = 0.0;
			double Shrink = 0.0;

			if (FMath::Abs(Collinear) > Epsilon)
			{
				const double PreviousLength = FMath::Sqrt(PreviousLengthSquared);
				const double NextLength = FMath::Sqrt(NextX * NextX + NextY * NextY);
				const double PreviousShiftX = Previous.X - PreviousY / PreviousLength;
				const double PreviousShiftY = Previous.Y + PreviousX / PreviousLength;
				const double NextShiftX = Next.X - NextY / NextLength;
				const double NextShiftY = Next.Y + NextX / NextLength;
				const double Factor = ((NextShiftX - PreviousShiftX) * NextY - (NextShiftY - PreviousShiftY) * NextX) / (PreviousX * NextY - PreviousY * NextX);

				TranslationX = PreviousShiftX + PreviousX * Factor - Point.X;
				TranslationY = PreviousShiftY + PreviousY * Factor - Point.Y;

				const double TranslationLengthSquared = TranslationX * TranslationX + TranslationY * TranslationY;

				if (TranslationLengthSquared <= 2.0)
				{
					return FVector2D(TranslationX, TranslationY);
				}

				Shrink = FMath::Sqrt(TranslationLengthSquared / 2.0);
			}
			else
			{
				bool bIsSameDirection = false;

				if (PreviousX > Epsilon)
				{
					bIsSameDirection = NextX > Epsilon;
				}
				else if (PreviousX < -Epsilon)
				{
					bIsSameDirection = NextX < -Epsilon;
				}
				else
				{
					bIsSameDirection = Sign(PreviousY) == Sign(NextY);
				}

				if (bIsSameDirection)
				{
					TranslationX = -PreviousY;
					TranslationY = PreviousX;
					Shrink = FMath::Sqrt(PreviousLengthSquared);
				}
				else
				{
					TranslationX = PreviousX;
					TranslationY = PreviousY;
					Shrink = FMath::Sqrt(PreviousLengthSquared / 2.0);
				}
			}

			return FVector2D(TranslationX / Shrink, TranslationY / Shrink);
		}

		/** `Vector2.clone().addScaledVector(vector, scale)`. */
		FVector2D Scaled(const FVector2D& Point, const FVector2D& Vector, const double Scale)
		{
			return FVector2D(Point.X + Vector.X * Scale, Point.Y + Vector.Y * Scale);
		}
	}

	FOriginalGeometry Box(const double Width, const double Height, const double Depth, const int32 WidthSegments, const int32 HeightSegments, const int32 DepthSegments)
	{
		FBuilder Builder;
		int32 GroupStart = 0;

		BuildPlane(Builder, GroupStart, 2, 1, 0, -1.0, -1.0, Depth, Height, Width, DepthSegments, HeightSegments, 0);
		BuildPlane(Builder, GroupStart, 2, 1, 0, 1.0, -1.0, Depth, Height, -Width, DepthSegments, HeightSegments, 1);
		BuildPlane(Builder, GroupStart, 0, 2, 1, 1.0, 1.0, Width, Depth, Height, WidthSegments, DepthSegments, 2);
		BuildPlane(Builder, GroupStart, 0, 2, 1, 1.0, -1.0, Width, Depth, -Height, WidthSegments, DepthSegments, 3);
		BuildPlane(Builder, GroupStart, 0, 1, 2, 1.0, -1.0, Width, Height, Depth, WidthSegments, HeightSegments, 4);
		BuildPlane(Builder, GroupStart, 0, 1, 2, -1.0, -1.0, Width, Height, -Depth, WidthSegments, HeightSegments, 5);

		return Builder.Finish();
	}

	FOriginalGeometry Bevel(const double A, const double B, const double C, const double Radius, const int32 Steps)
	{
		FOriginalGeometry Geometry = Box(A, B, C, Steps * 2 + 1, Steps * 2 + 1, Steps * 2 + 1);
		const FVector Half(A / 2.0, B / 2.0, C / 2.0);

		for (int32 Vertex = 0; Vertex < Geometry.VertexCount(); ++Vertex)
		{
			FVector Point(Geometry.Positions[Vertex].X, Geometry.Positions[Vertex].Y, Geometry.Positions[Vertex].Z);
			FVector Core;

			for (int32 Axis = 0; Axis < 3; ++Axis)
			{
				const double Limit = Half[Axis];
				const double Fraction = Point[Axis] / Limit;

				Point[Axis] = Sign(Fraction) * (Limit - Radius + Radius * (FMath::Abs(Fraction) * (2 * Steps + 1) - 1.0) / (2 * Steps));
				Core[Axis] = FMath::Max(Radius - Limit, FMath::Min(Limit - Radius, Point[Axis]));
			}

			const FVector Normal = ThreeMath::Normalize(Point - Core);
			Geometry.Normals[Vertex] = FVector3f(Normal);

			const FVector Rounded = Normal * Radius + Core;
			Geometry.Positions[Vertex] = FVector3f(Rounded);
		}

		return Geometry;
	}

	FOriginalGeometry Cylinder(const double RadiusTop, const double RadiusBottom, const double Height, const int32 RadialSegments, const int32 HeightSegments, const bool bIsOpenEnded, const double ThetaStart, const double ThetaLength)
	{
		FBuilder Builder;
		int32 GroupStart = 0;
		const double HalfHeight = Height / 2.0;
		const double Slope = (RadiusBottom - RadiusTop) / Height;
		TArray<TArray<int32>> Grid;
		int32 Count = 0;

		for (int32 Y = 0; Y <= HeightSegments; ++Y)
		{
			TArray<int32>& Row = Grid.AddDefaulted_GetRef();
			const double V = static_cast<double>(Y) / HeightSegments;
			const double Radius = V * (RadiusBottom - RadiusTop) + RadiusTop;

			for (int32 X = 0; X <= RadialSegments; ++X)
			{
				const double U = static_cast<double>(X) / RadialSegments;
				const double Theta = U * ThetaLength + ThetaStart;
				const double Sin = FMath::Sin(Theta);
				const double Cos = FMath::Cos(Theta);

				Row.Add(Builder.AddVertex(FVector(Radius * Sin, -V * Height + HalfHeight, Radius * Cos), ThreeMath::Normalize(FVector(Sin, Slope, Cos)), FVector2D(U, 1.0 - V)));
			}
		}

		for (int32 X = 0; X < RadialSegments; ++X)
		{
			for (int32 Y = 0; Y < HeightSegments; ++Y)
			{
				const int32 A = Grid[Y][X];
				const int32 B = Grid[Y + 1][X];
				const int32 C = Grid[Y + 1][X + 1];
				const int32 D = Grid[Y][X + 1];

				if (RadiusTop > 0.0 || Y != 0)
				{
					Builder.AddTriangle(A, B, D);
					Count += 3;
				}

				if (RadiusBottom > 0.0 || Y != HeightSegments - 1)
				{
					Builder.AddTriangle(B, C, D);
					Count += 3;
				}
			}
		}

		Builder.Groups.Add({.Start = GroupStart, .Count = Count, .MaterialIndex = 0});
		GroupStart += Count;

		if (!bIsOpenEnded)
		{
			if (RadiusTop > 0.0)
			{
				BuildCap(Builder, GroupStart, true, RadiusTop, HalfHeight, RadialSegments, ThetaStart, ThetaLength);
			}

			if (RadiusBottom > 0.0)
			{
				BuildCap(Builder, GroupStart, false, RadiusBottom, HalfHeight, RadialSegments, ThetaStart, ThetaLength);
			}
		}

		return Builder.Finish();
	}

	FOriginalGeometry Sphere(const double Radius, const int32 InWidthSegments, const int32 InHeightSegments, const double PhiStart, const double PhiLength, const double ThetaStart, const double ThetaLength)
	{
		const int32 WidthSegments = FMath::Max(3, InWidthSegments);
		const int32 HeightSegments = FMath::Max(2, InHeightSegments);
		const double ThetaEnd = FMath::Min(ThetaStart + ThetaLength, UE_DOUBLE_PI);
		FBuilder Builder;
		TArray<TArray<int32>> Grid;

		for (int32 Iy = 0; Iy <= HeightSegments; ++Iy)
		{
			TArray<int32>& Row = Grid.AddDefaulted_GetRef();
			const double V = static_cast<double>(Iy) / HeightSegments;
			double UOffset = 0.0;

			if (Iy == 0 && ThetaStart == 0.0)
			{
				UOffset = 0.5 / WidthSegments;
			}
			else if (Iy == HeightSegments && ThetaEnd == UE_DOUBLE_PI)
			{
				UOffset = -0.5 / WidthSegments;
			}

			for (int32 Ix = 0; Ix <= WidthSegments; ++Ix)
			{
				const double U = static_cast<double>(Ix) / WidthSegments;
				const FVector Position(
					-Radius * FMath::Cos(PhiStart + U * PhiLength) * FMath::Sin(ThetaStart + V * ThetaLength), Radius * FMath::Cos(ThetaStart + V * ThetaLength), Radius * FMath::Sin(PhiStart + U * PhiLength) * FMath::Sin(ThetaStart + V * ThetaLength));

				Row.Add(Builder.AddVertex(Position, ThreeMath::Normalize(Position), FVector2D(U + UOffset, 1.0 - V)));
			}
		}

		for (int32 Iy = 0; Iy < HeightSegments; ++Iy)
		{
			for (int32 Ix = 0; Ix < WidthSegments; ++Ix)
			{
				const int32 A = Grid[Iy][Ix + 1];
				const int32 B = Grid[Iy][Ix];
				const int32 C = Grid[Iy + 1][Ix];
				const int32 D = Grid[Iy + 1][Ix + 1];

				if (Iy != 0 || ThetaStart > 0.0)
				{
					Builder.AddTriangle(A, B, D);
				}

				if (Iy != HeightSegments - 1 || ThetaEnd < UE_DOUBLE_PI)
				{
					Builder.AddTriangle(B, C, D);
				}
			}
		}

		return Builder.Finish();
	}

	FOriginalGeometry Torus(const double Radius, const double Tube, const int32 RadialSegments, const int32 TubularSegments, const double Arc)
	{
		FBuilder Builder;

		for (int32 J = 0; J <= RadialSegments; ++J)
		{
			for (int32 I = 0; I <= TubularSegments; ++I)
			{
				const double U = static_cast<double>(I) / TubularSegments * Arc;
				const double V = static_cast<double>(J) / RadialSegments * UE_DOUBLE_PI * 2.0;
				const FVector Position((Radius + Tube * FMath::Cos(V)) * FMath::Cos(U), (Radius + Tube * FMath::Cos(V)) * FMath::Sin(U), Tube * FMath::Sin(V));
				const FVector Centre(Radius * FMath::Cos(U), Radius * FMath::Sin(U), 0.0);

				Builder.AddVertex(Position, ThreeMath::Normalize(Position - Centre), FVector2D(static_cast<double>(I) / TubularSegments, static_cast<double>(J) / RadialSegments));
			}
		}

		for (int32 J = 1; J <= RadialSegments; ++J)
		{
			for (int32 I = 1; I <= TubularSegments; ++I)
			{
				const int32 A = (TubularSegments + 1) * J + I - 1;
				const int32 B = (TubularSegments + 1) * (J - 1) + I - 1;
				const int32 C = (TubularSegments + 1) * (J - 1) + I;
				const int32 D = (TubularSegments + 1) * J + I;

				Builder.AddTriangle(A, B, D);
				Builder.AddTriangle(B, C, D);
			}
		}

		return Builder.Finish();
	}

	FOriginalGeometry Lathe(const TConstArrayView<FVector2D> Points, const int32 Segments, const double PhiStart, const double InPhiLength)
	{
		const double PhiLength = FMath::Clamp(InPhiLength, 0.0, UE_DOUBLE_TWO_PI);
		const double InverseSegments = 1.0 / Segments;
		const int32 Last = Points.Num() - 1;
		TArray<FVector> ProfileNormals;
		FVector PreviousNormal = FVector::ZeroVector;

		// three.js averages each inner point's two segment normals, and gives the last point its last segment's normal without normalising it.
		for (int32 Point = 0; Point <= Last; ++Point)
		{
			if (Point == 0)
			{
				const double Dx = Points[Point + 1].X - Points[Point].X;
				const double Dy = Points[Point + 1].Y - Points[Point].Y;
				const FVector Normal(Dy * 1.0, -Dx, Dy * 0.0);
				PreviousNormal = Normal;
				ProfileNormals.Add(ThreeMath::Normalize(Normal));
			}
			else if (Point == Last)
			{
				ProfileNormals.Add(PreviousNormal);
			}
			else
			{
				const double Dx = Points[Point + 1].X - Points[Point].X;
				const double Dy = Points[Point + 1].Y - Points[Point].Y;
				const FVector Normal(Dy * 1.0, -Dx, Dy * 0.0);
				ProfileNormals.Add(ThreeMath::Normalize(Normal + PreviousNormal));
				PreviousNormal = Normal;
			}
		}

		FBuilder Builder;

		for (int32 I = 0; I <= Segments; ++I)
		{
			const double Phi = PhiStart + I * InverseSegments * PhiLength;
			const double Sin = FMath::Sin(Phi);
			const double Cos = FMath::Cos(Phi);

			for (int32 J = 0; J <= Last; ++J)
			{
				const FVector& Normal = ProfileNormals[J];

				Builder.AddVertex(FVector(Points[J].X * Sin, Points[J].Y, Points[J].X * Cos), FVector(Normal.X * Sin, Normal.Y, Normal.X * Cos), FVector2D(static_cast<double>(I) / Segments, static_cast<double>(J) / Last));
			}
		}

		for (int32 I = 0; I < Segments; ++I)
		{
			for (int32 J = 0; J < Last; ++J)
			{
				const int32 Base = J + I * Points.Num();
				const int32 A = Base;
				const int32 B = Base + Points.Num();
				const int32 C = Base + Points.Num() + 1;
				const int32 D = Base + 1;

				Builder.AddTriangle(A, B, D);
				Builder.AddTriangle(C, D, B);
			}
		}

		return Builder.Finish();
	}

	FOriginalGeometry Tube(const FCatmullRomCurve3& Path, const int32 TubularSegments, const double Radius, const int32 RadialSegments, const bool bIsClosed)
	{
		const FFrenetFrames Frames = Path.ComputeFrenetFrames(TubularSegments, bIsClosed);
		FBuilder Builder;

		const auto AddRing = [&](const int32 Ring) {
			const FVector Centre = Path.GetPointAt(static_cast<double>(Ring) / TubularSegments);
			const FVector& N = Frames.Normals[Ring];
			const FVector& B = Frames.Binormals[Ring];

			for (int32 J = 0; J <= RadialSegments; ++J)
			{
				const double V = static_cast<double>(J) / RadialSegments * UE_DOUBLE_PI * 2.0;
				const double Sin = FMath::Sin(V);
				const double Cos = -FMath::Cos(V);
				const FVector Normal = ThreeMath::Normalize(FVector(Cos * N.X + Sin * B.X, Cos * N.Y + Sin * B.Y, Cos * N.Z + Sin * B.Z));

				Builder.Positions.Add(FVector(Centre.X + Radius * Normal.X, Centre.Y + Radius * Normal.Y, Centre.Z + Radius * Normal.Z));
				Builder.Normals.Add(Normal);
			}
		};

		for (int32 Ring = 0; Ring < TubularSegments; ++Ring)
		{
			AddRing(Ring);
		}

		AddRing(bIsClosed ? 0 : TubularSegments);

		for (int32 I = 0; I <= TubularSegments; ++I)
		{
			for (int32 J = 0; J <= RadialSegments; ++J)
			{
				Builder.TextureCoordinates.Add(FVector2D(static_cast<double>(I) / TubularSegments, static_cast<double>(J) / RadialSegments));
			}
		}

		for (int32 J = 1; J <= TubularSegments; ++J)
		{
			for (int32 I = 1; I <= RadialSegments; ++I)
			{
				const int32 A = (RadialSegments + 1) * (J - 1) + (I - 1);
				const int32 B = (RadialSegments + 1) * J + (I - 1);
				const int32 C = (RadialSegments + 1) * J + I;
				const int32 D = (RadialSegments + 1) * (J - 1) + I;

				Builder.AddTriangle(A, B, D);
				Builder.AddTriangle(B, C, D);
			}
		}

		return Builder.Finish();
	}

	FOriginalGeometry Extrude(const FShape2d& Shape, const FExtrudeOptions& Options)
	{
		const bool bIsBevelled = Options.bIsBevelEnabled;
		const int32 Steps = Options.Steps;
		const double Depth = Options.Depth;
		const int32 BevelSegments = bIsBevelled ? Options.BevelSegments : 0;
		const double BevelThickness = bIsBevelled ? Options.BevelThickness : 0.0;
		const double BevelSize = bIsBevelled ? Options.BevelSize.Get(Options.BevelThickness - 0.1) : 0.0;
		const double BevelOffset = bIsBevelled ? Options.BevelOffset : 0.0;

		TArray<FVector2D> Contour = Shape.ExtractPoints(Options.CurveSegments);

		if (!IsClockWise(Contour))
		{
			Algo::Reverse(Contour);
		}

		MergeOverlappingPoints(Contour);

		const int32 ContourCount = Contour.Num();
		TArray<FVector2D> Movements;

		for (int32 Point = 0, Previous = ContourCount - 1, Next = 1; Point < ContourCount; ++Point, ++Previous, ++Next)
		{
			if (Previous == ContourCount)
			{
				Previous = 0;
			}
			if (Next == ContourCount)
			{
				Next = 0;
			}

			Movements.Add(BevelVector(Contour[Point], Contour[Previous], Contour[Next]));
		}

		// The layered vertices the faces are cut from, three.js's `placeholder`.
		TArray<FVector> Layers;
		TArray<int32> Faces;

		if (BevelSegments == 0)
		{
			Faces = Earcut::Triangulate(Contour);
		}
		else
		{
			TArray<FVector2D> FirstLayer;

			for (int32 Layer = 0; Layer < BevelSegments; ++Layer)
			{
				const double T = static_cast<double>(Layer) / BevelSegments;
				const double Z = BevelThickness * FMath::Cos(T * UE_DOUBLE_PI / 2.0);
				const double Size = BevelSize * FMath::Sin(T * UE_DOUBLE_PI / 2.0) + BevelOffset;

				for (int32 Point = 0; Point < ContourCount; ++Point)
				{
					const FVector2D Moved = Scaled(Contour[Point], Movements[Point], Size);
					Layers.Add(FVector(Moved.X, Moved.Y, -Z));

					if (T == 0.0)
					{
						FirstLayer.Add(Moved);
					}
				}
			}

			Faces = Earcut::Triangulate(FirstLayer);
		}

		const double FullSize = BevelSize + BevelOffset;

		for (int32 Point = 0; Point < ContourCount; ++Point)
		{
			const FVector2D Moved = bIsBevelled ? Scaled(Contour[Point], Movements[Point], FullSize) : Contour[Point];
			Layers.Add(FVector(Moved.X, Moved.Y, 0.0));
		}

		for (int32 Step = 1; Step <= Steps; ++Step)
		{
			for (int32 Point = 0; Point < ContourCount; ++Point)
			{
				const FVector2D Moved = bIsBevelled ? Scaled(Contour[Point], Movements[Point], FullSize) : Contour[Point];
				Layers.Add(FVector(Moved.X, Moved.Y, Depth / Steps * Step));
			}
		}

		for (int32 Layer = BevelSegments - 1; Layer >= 0; --Layer)
		{
			const double T = static_cast<double>(Layer) / BevelSegments;
			const double Z = BevelThickness * FMath::Cos(T * UE_DOUBLE_PI / 2.0);
			const double Size = BevelSize * FMath::Sin(T * UE_DOUBLE_PI / 2.0) + BevelOffset;

			for (int32 Point = 0; Point < ContourCount; ++Point)
			{
				const FVector2D Moved = Scaled(Contour[Point], Movements[Point], Size);
				Layers.Add(FVector(Moved.X, Moved.Y, Depth + Z));
			}
		}

		FBuilder Builder;

		const auto AddLid = [&](const int32 A, const int32 B, const int32 C) {
			for (const int32 Vertex : {A, B, C})
			{
				Builder.Positions.Add(Layers[Vertex]);
				Builder.TextureCoordinates.Add(FVector2D(Layers[Vertex].X, Layers[Vertex].Y));
			}
		};

		const auto AddWall = [&](const int32 A, const int32 B, const int32 C, const int32 D) {
			for (const int32 Vertex : {A, B, D, B, C, D})
			{
				Builder.Positions.Add(Layers[Vertex]);
			}

			const FVector& PA = Layers[A];
			const FVector& PB = Layers[B];
			const FVector& PC = Layers[C];
			const FVector& PD = Layers[D];
			const bool bAlongX = FMath::Abs(PA.Y - PB.Y) < FMath::Abs(PA.X - PB.X);
			const FVector2D UA(bAlongX ? PA.X : PA.Y, 1.0 - PA.Z);
			const FVector2D UB(bAlongX ? PB.X : PB.Y, 1.0 - PB.Z);
			const FVector2D UC(bAlongX ? PC.X : PC.Y, 1.0 - PC.Z);
			const FVector2D UD(bAlongX ? PD.X : PD.Y, 1.0 - PD.Z);

			Builder.TextureCoordinates.Append({UA, UB, UD, UB, UC, UD});
		};

		const int32 FaceCount = Faces.Num() / 3;
		const int32 LayerCount = Steps + BevelSegments * 2;
		int32 GroupStart = Builder.Positions.Num();

		if (bIsBevelled)
		{
			for (int32 Face = 0; Face < FaceCount; ++Face)
			{
				AddLid(Faces[Face * 3 + 2], Faces[Face * 3 + 1], Faces[Face * 3]);
			}

			const int32 Top = ContourCount * LayerCount;

			for (int32 Face = 0; Face < FaceCount; ++Face)
			{
				AddLid(Faces[Face * 3] + Top, Faces[Face * 3 + 1] + Top, Faces[Face * 3 + 2] + Top);
			}
		}
		else
		{
			for (int32 Face = 0; Face < FaceCount; ++Face)
			{
				AddLid(Faces[Face * 3 + 2], Faces[Face * 3 + 1], Faces[Face * 3]);
			}

			const int32 Top = ContourCount * Steps;

			for (int32 Face = 0; Face < FaceCount; ++Face)
			{
				AddLid(Faces[Face * 3] + Top, Faces[Face * 3 + 1] + Top, Faces[Face * 3 + 2] + Top);
			}
		}

		Builder.Groups.Add({.Start = GroupStart, .Count = Builder.Positions.Num() - GroupStart, .MaterialIndex = 0});
		GroupStart = Builder.Positions.Num();

		for (int32 Point = ContourCount - 1; Point >= 0; --Point)
		{
			const int32 Previous = Point - 1 < 0 ? ContourCount - 1 : Point - 1;

			for (int32 Layer = 0; Layer < LayerCount; ++Layer)
			{
				const int32 Below = ContourCount * Layer;
				const int32 Above = ContourCount * (Layer + 1);

				AddWall(Point + Below, Previous + Below, Previous + Above, Point + Above);
			}
		}

		Builder.Groups.Add({.Start = GroupStart, .Count = Builder.Positions.Num() - GroupStart, .MaterialIndex = 1});

		FOriginalGeometry Geometry;

		for (const FVector& Position : Builder.Positions)
		{
			Geometry.Positions.Add(FVector3f(Position));
		}
		for (const FVector2D& TextureCoordinate : Builder.TextureCoordinates)
		{
			Geometry.TextureCoordinates.Add(FVector2f(TextureCoordinate));
		}

		Geometry.Groups = Builder.Groups;
		Geometry.ComputeVertexNormals();

		return Geometry;
	}

	FOriginalGeometry Plane(const double Width, const double Height, const int32 WidthSegments, const int32 HeightSegments)
	{
		const double WidthHalf = Width / 2.0;
		const double HeightHalf = Height / 2.0;
		const int32 GridX1 = WidthSegments + 1;
		const int32 GridY1 = HeightSegments + 1;
		const double SegmentWidth = Width / WidthSegments;
		const double SegmentHeight = Height / HeightSegments;
		FBuilder Builder;

		for (int32 Iy = 0; Iy < GridY1; ++Iy)
		{
			const double Y = Iy * SegmentHeight - HeightHalf;

			for (int32 Ix = 0; Ix < GridX1; ++Ix)
			{
				const double X = Ix * SegmentWidth - WidthHalf;

				Builder.AddVertex(FVector(X, -Y, 0.0), FVector(0.0, 0.0, 1.0), FVector2D(static_cast<double>(Ix) / WidthSegments, 1.0 - static_cast<double>(Iy) / HeightSegments));
			}
		}

		for (int32 Iy = 0; Iy < HeightSegments; ++Iy)
		{
			for (int32 Ix = 0; Ix < WidthSegments; ++Ix)
			{
				const int32 A = Ix + GridX1 * Iy;
				const int32 B = Ix + GridX1 * (Iy + 1);
				const int32 C = (Ix + 1) + GridX1 * (Iy + 1);
				const int32 D = (Ix + 1) + GridX1 * Iy;

				Builder.AddTriangle(A, B, D);
				Builder.AddTriangle(B, C, D);
			}
		}

		return Builder.Finish();
	}

	TArray<FVector2D> SplinePoints(const TConstArrayView<FVector2D> Points, const int32 Divisions)
	{
		const int32 Count = Points.Num();
		TArray<FVector2D> Sampled;

		for (int32 Division = 0; Division <= Divisions; ++Division)
		{
			const double Position = (Count - 1) * (static_cast<double>(Division) / Divisions);
			const int32 Segment = FMath::FloorToInt32(Position);
			const double Weight = Position - Segment;
			const FVector2D& P0 = Points[Segment == 0 ? Segment : Segment - 1];
			const FVector2D& P1 = Points[Segment];
			const FVector2D& P2 = Points[Segment > Count - 2 ? Count - 1 : Segment + 1];
			const FVector2D& P3 = Points[Segment > Count - 3 ? Count - 1 : Segment + 2];

			Sampled.Add(FVector2D(CatmullRom(Weight, P0.X, P1.X, P2.X, P3.X), CatmullRom(Weight, P0.Y, P1.Y, P2.Y, P3.Y)));
		}

		return Sampled;
	}
}
