#include "Kernel/Shape2d.h"

namespace Perihelion
{
	namespace
	{
		/** three.js's `QuadraticBezier`, term by term in its order. */
		double QuadraticBezier(const double T, const double P0, const double P1, const double P2)
		{
			const double K = 1.0 - T;

			return K * K * P0 + 2.0 * (1.0 - T) * T * P1 + T * T * P2;
		}

		/** three.js's `CubicBezier`, term by term in its order. */
		double CubicBezier(const double T, const double P0, const double P1, const double P2, const double P3)
		{
			const double K = 1.0 - T;

			return K * K * K * P0 + 3.0 * K * K * T * P1 + 3.0 * (1.0 - T) * T * T * P2 + T * T * T * P3;
		}
	}

	FVector2D FShape2d::FCurve::GetPoint(const double Parameter) const
	{
		switch (Points.Num())
		{
			case 2:
				return Parameter == 1.0 ? Points[1] : (Points[1] - Points[0]) * Parameter + Points[0];
			case 3:
				return FVector2D(QuadraticBezier(Parameter, Points[0].X, Points[1].X, Points[2].X), QuadraticBezier(Parameter, Points[0].Y, Points[1].Y, Points[2].Y));
			default:
				return FVector2D(CubicBezier(Parameter, Points[0].X, Points[1].X, Points[2].X, Points[3].X), CubicBezier(Parameter, Points[0].Y, Points[1].Y, Points[2].Y, Points[3].Y));
		}
	}

	FShape2d& FShape2d::MoveTo(const double X, const double Y)
	{
		CurrentPoint = FVector2D(X, Y);

		return *this;
	}

	FShape2d& FShape2d::LineTo(const double X, const double Y)
	{
		Curves.Add({{CurrentPoint, FVector2D(X, Y)}});
		CurrentPoint = FVector2D(X, Y);

		return *this;
	}

	FShape2d& FShape2d::QuadraticCurveTo(const double ControlX, const double ControlY, const double X, const double Y)
	{
		Curves.Add({{CurrentPoint, FVector2D(ControlX, ControlY), FVector2D(X, Y)}});
		CurrentPoint = FVector2D(X, Y);

		return *this;
	}

	FShape2d& FShape2d::BezierCurveTo(const double FirstControlX, const double FirstControlY, const double SecondControlX, const double SecondControlY, const double X, const double Y)
	{
		Curves.Add({{CurrentPoint, FVector2D(FirstControlX, FirstControlY), FVector2D(SecondControlX, SecondControlY), FVector2D(X, Y)}});
		CurrentPoint = FVector2D(X, Y);

		return *this;
	}

	FShape2d& FShape2d::ClosePath()
	{
		check(!Curves.IsEmpty());

		const FVector2D Start = Curves[0].GetPoint(0.0);
		const FVector2D End = Curves.Last().GetPoint(1.0);

		if (Start != End)
		{
			Curves.Add({{End, Start}});
		}

		return *this;
	}

	TArray<FVector2D> FShape2d::ExtractPoints(const int32 Divisions) const
	{
		TArray<FVector2D> Extracted;

		for (const FCurve& Curve : Curves)
		{
			const int32 Resolution = Curve.Points.Num() == 2 ? 1 : Divisions;

			for (int32 Step = 0; Step <= Resolution; ++Step)
			{
				const FVector2D Point = Curve.GetPoint(static_cast<double>(Step) / Resolution);

				if (Extracted.IsEmpty() || Extracted.Last() != Point)
				{
					Extracted.Add(Point);
				}
			}
		}

		return Extracted;
	}
}
