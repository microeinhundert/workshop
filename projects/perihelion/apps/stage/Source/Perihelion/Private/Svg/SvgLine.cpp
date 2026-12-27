#include "Svg/SvgLine.h"

#include "Svg/SvgPart.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The most steps one curve is cut into.
		 */
		constexpr int32 MostSteps = 2048;

		/**
		 * The angle between two ways, radians, 0 where one has no length.
		 */
		double TurnBetween(const FVector2D& First, const FVector2D& Second)
		{
			const double Left = LeftOf(First, Second);
			const double Forward = FVector2D::DotProduct(First, Second);

			return Left == 0.0 && Forward == 0.0 ? 0.0 : FMath::Abs(FMath::Atan2(Left, Forward));
		}

		/**
		 * How many straight steps stay close enough to a curve.
		 */
		int32 StepsOf(const FVector2D& Start, const FSvgCurve& Curve, const FSvgMatrix& Matrix, const FSvgFineness& Fineness)
		{
			if (Curve.bIsStraight)
			{
				return 1;
			}

			const FVector2D Leaves = Matrix.Turned(Curve.First - Start);
			const FVector2D Between = Matrix.Turned(Curve.Second - Curve.First);
			const FVector2D Arrives = Matrix.Turned(Curve.End - Curve.Second);
			const double Bend = FMath::Max((Between - Leaves).Size(), (Arrives - Between).Size());
			// A step of a cubic leaves it by at most three quarters of its bend over the steps' square.
			const double ByDistance = FMath::Sqrt(0.75 * Bend / Fineness.Tolerance);
			const double ByTurn = (TurnBetween(Leaves, Between) + TurnBetween(Between, Arrives)) / Fineness.MostTurn;

			return FMath::Clamp(static_cast<int32>(FMath::Min(FMath::CeilToDouble(FMath::Max(ByDistance, ByTurn)), static_cast<double>(MostSteps))), 1, MostSteps);
		}

		/**
		 * The point a share of the way along a curve.
		 */
		FVector2D PointAt(const FVector2D& Start, const FSvgCurve& Curve, const double Share)
		{
			const double Rest = 1.0 - Share;

			return Rest * Rest * Rest * Start + 3.0 * Rest * Rest * Share * Curve.First + 3.0 * Rest * Share * Share * Curve.Second + Share * Share * Share * Curve.End;
		}

		/**
		 * Whether two points are one in the drawing, whose numbers are floats there.
		 */
		bool IsSamePlace(const FVector2D& First, const FVector2D& Second, const FSvgMatrix& Matrix)
		{
			return FVector2f(Matrix.Placed(First)) == FVector2f(Matrix.Placed(Second));
		}
	}

	TOptional<FSvgLine> LineOf(const FSvgContour& Contour, const FSvgMatrix& Matrix, const FSvgFineness& Fineness, const FSvgFineness& Coarsest, FSvgLineBudget& Left)
	{
		FSvgLine Line;
		Line.bIsClosed = Contour.bIsClosed;
		Line.Points.Add({.Place = Contour.Start, .bIsCorner = true});
		FVector2D Start = Contour.Start;
		--Left.Points;

		for (const FSvgCurve& Curve : Contour.Curves)
		{
			const int32 Steps = StepsOf(Start, Curve, Matrix, Fineness);
			Left.Spare += Steps - StepsOf(Start, Curve, Matrix, Coarsest);
			Left.Steps -= Steps;
			Left.Work.Take(Steps);

			if (Left.IsSpent())
			{
				return {};
			}

			for (int32 Step = 1; Step <= Steps; ++Step)
			{
				const bool bIsEnd = Step == Steps;
				const FVector2D Place = bIsEnd ? Curve.End : PointAt(Start, Curve, static_cast<double>(Step) / Steps);

				if (!IsSamePlace(Place, Line.Points.Last().Place, Matrix))
				{
					--Left.Points;

					if (Left.IsSpent())
					{
						return {};
					}

					Line.Points.Add({.Place = Place, .bIsCorner = bIsEnd});
				}
				else if (bIsEnd)
				{
					Line.Points.Last().bIsCorner = true;
				}
			}

			Start = Curve.End;
		}

		while (Line.bIsClosed && Line.Points.Num() > 1 && IsSamePlace(Line.Points[0].Place, Line.Points.Last().Place, Matrix))
		{
			Line.Points.Pop();
		}

		return Left.IsSpent() ? TOptional<FSvgLine>() : Line;
	}
}
