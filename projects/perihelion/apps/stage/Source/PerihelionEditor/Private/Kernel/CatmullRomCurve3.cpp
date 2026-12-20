#include "Kernel/CatmullRomCurve3.h"

#include "Kernel/ThreeMath.h"

namespace Perihelion
{
	namespace
	{
		/** three.js's `CubicPoly`: the cubic through two values with two tangents. */
		struct FCubicPoly
		{
			double C0 = 0.0;
			double C1 = 0.0;
			double C2 = 0.0;
			double C3 = 0.0;

			static FCubicPoly Hermite(const double X0, const double X1, const double T0, const double T1)
			{
				return {X0, T0, -3.0 * X0 + 3.0 * X1 - 2.0 * T0 - T1, 2.0 * X0 - 2.0 * X1 + T0 + T1};
			}

			static FCubicPoly Uniform(const double X0, const double X1, const double X2, const double X3, const double Tension)
			{
				return Hermite(X1, X2, Tension * (X2 - X0), Tension * (X3 - X1));
			}

			static FCubicPoly Nonuniform(const double X0, const double X1, const double X2, const double X3, const double Dt0, const double Dt1, const double Dt2)
			{
				double T1 = (X1 - X0) / Dt0 - (X2 - X0) / (Dt0 + Dt1) + (X2 - X1) / Dt1;
				double T2 = (X2 - X1) / Dt1 - (X3 - X1) / (Dt1 + Dt2) + (X3 - X2) / Dt2;
				T1 *= Dt1;
				T2 *= Dt1;

				return Hermite(X1, X2, T1, T2);
			}

			double Calc(const double T) const
			{
				const double T2 = T * T;
				const double T3 = T2 * T;

				return C0 + C1 * T + C2 * T2 + C3 * T3;
			}
		};

		/** three.js's `distanceToSquared`. */
		double DistanceSquared(const FVector& From, const FVector& To)
		{
			const double Dx = From.X - To.X;
			const double Dy = From.Y - To.Y;
			const double Dz = From.Z - To.Z;

			return Dx * Dx + Dy * Dy + Dz * Dz;
		}

		/** The smallest difference three.js tells from none, `Number.EPSILON`. */
		constexpr double Epsilon = 2.220446049250313e-16;
	}

	FCatmullRomCurve3::FCatmullRomCurve3(TArray<FVector> InPoints, const bool bInIsClosed, const ECatmullRomType InType, const double InTension) : Points(MoveTemp(InPoints)), bIsClosed(bInIsClosed), Type(InType), Tension(InTension)
	{
		check(Points.Num() >= 2);

		ArcLengths.Reserve(ArcLengthDivisions + 1);
		ArcLengths.Add(0.0);

		FVector Last = GetPoint(0.0);
		double Sum = 0.0;

		for (int32 Division = 1; Division <= ArcLengthDivisions; ++Division)
		{
			const FVector Current = GetPoint(static_cast<double>(Division) / ArcLengthDivisions);
			Sum += FMath::Sqrt(DistanceSquared(Current, Last));
			ArcLengths.Add(Sum);
			Last = Current;
		}
	}

	FVector FCatmullRomCurve3::GetPoint(const double Parameter) const
	{
		const int32 Count = Points.Num();
		const double Position = (Count - (bIsClosed ? 0 : 1)) * Parameter;
		int32 Segment = FMath::FloorToInt32(Position);
		double Weight = Position - Segment;

		if (bIsClosed)
		{
			Segment += Segment > 0 ? 0 : (FMath::FloorToInt32(FMath::Abs(Segment) / static_cast<double>(Count)) + 1) * Count;
		}
		else if (Weight == 0.0 && Segment == Count - 1)
		{
			Segment = Count - 2;
			Weight = 1.0;
		}

		// three.js extrapolates a missing end point into one scratch vector, so with two points the first is overwritten by the last.
		FVector Scratch;
		const FVector* P0 = nullptr;

		if (bIsClosed || Segment > 0)
		{
			P0 = &Points[(Segment - 1) % Count];
		}
		else
		{
			Scratch = Points[0] - Points[1] + Points[0];
			P0 = &Scratch;
		}

		const FVector& P1 = Points[Segment % Count];
		const FVector& P2 = Points[(Segment + 1) % Count];
		const FVector* P3 = nullptr;

		if (bIsClosed || Segment + 2 < Count)
		{
			P3 = &Points[(Segment + 2) % Count];
		}
		else
		{
			Scratch = Points[Count - 1] - Points[Count - 2] + Points[Count - 1];
			P3 = &Scratch;
		}

		FCubicPoly X;
		FCubicPoly Y;
		FCubicPoly Z;

		if (Type == ECatmullRomType::Uniform)
		{
			X = FCubicPoly::Uniform(P0->X, P1.X, P2.X, P3->X, Tension);
			Y = FCubicPoly::Uniform(P0->Y, P1.Y, P2.Y, P3->Y, Tension);
			Z = FCubicPoly::Uniform(P0->Z, P1.Z, P2.Z, P3->Z, Tension);
		}
		else
		{
			const double Power = Type == ECatmullRomType::Chordal ? 0.5 : 0.25;
			double Dt0 = FMath::Pow(DistanceSquared(*P0, P1), Power);
			double Dt1 = FMath::Pow(DistanceSquared(P1, P2), Power);
			double Dt2 = FMath::Pow(DistanceSquared(P2, *P3), Power);

			if (Dt1 < 1e-4)
			{
				Dt1 = 1.0;
			}
			if (Dt0 < 1e-4)
			{
				Dt0 = Dt1;
			}
			if (Dt2 < 1e-4)
			{
				Dt2 = Dt1;
			}

			X = FCubicPoly::Nonuniform(P0->X, P1.X, P2.X, P3->X, Dt0, Dt1, Dt2);
			Y = FCubicPoly::Nonuniform(P0->Y, P1.Y, P2.Y, P3->Y, Dt0, Dt1, Dt2);
			Z = FCubicPoly::Nonuniform(P0->Z, P1.Z, P2.Z, P3->Z, Dt0, Dt1, Dt2);
		}

		return FVector(X.Calc(Weight), Y.Calc(Weight), Z.Calc(Weight));
	}

	FVector FCatmullRomCurve3::GetPointAt(const double Fraction) const
	{
		return GetPoint(ParameterAt(Fraction));
	}

	FVector FCatmullRomCurve3::GetTangentAt(const double Fraction) const
	{
		return GetTangent(ParameterAt(Fraction));
	}

	double FCatmullRomCurve3::GetLength() const
	{
		return ArcLengths.Last();
	}

	bool FCatmullRomCurve3::IsClosed() const
	{
		return bIsClosed;
	}

	double FCatmullRomCurve3::ParameterAt(const double Fraction) const
	{
		const int32 Count = ArcLengths.Num();
		const double Target = Fraction * ArcLengths[Count - 1];
		int32 Low = 0;
		int32 High = Count - 1;

		while (Low <= High)
		{
			const int32 Middle = FMath::FloorToInt32(Low + (High - Low) / 2.0);
			const double Comparison = ArcLengths[Middle] - Target;

			if (Comparison < 0.0)
			{
				Low = Middle + 1;
			}
			else if (Comparison > 0.0)
			{
				High = Middle - 1;
			}
			else
			{
				High = Middle;
				break;
			}
		}

		const int32 Index = High;

		if (ArcLengths[Index] == Target)
		{
			return static_cast<double>(Index) / (Count - 1);
		}

		const double LengthBefore = ArcLengths[Index];
		const double SegmentLength = ArcLengths[Index + 1] - LengthBefore;
		const double SegmentFraction = (Target - LengthBefore) / SegmentLength;

		return (Index + SegmentFraction) / (Count - 1);
	}

	FVector FCatmullRomCurve3::GetTangent(const double Parameter) const
	{
		constexpr double Delta = 1e-4;
		const double Before = FMath::Max(0.0, Parameter - Delta);
		const double After = FMath::Min(1.0, Parameter + Delta);

		return ThreeMath::Normalize(GetPoint(After) - GetPoint(Before));
	}

	FFrenetFrames FCatmullRomCurve3::ComputeFrenetFrames(const int32 Segments, const bool bIsClosedFrames) const
	{
		FFrenetFrames Frames;

		for (int32 Index = 0; Index <= Segments; ++Index)
		{
			Frames.Tangents.Add(GetTangentAt(static_cast<double>(Index) / Segments));
		}

		const FVector& FirstTangent = Frames.Tangents[0];
		double Smallest = TNumericLimits<double>::Max();
		FVector Axis = FVector::ZeroVector;

		if (FMath::Abs(FirstTangent.X) <= Smallest)
		{
			Smallest = FMath::Abs(FirstTangent.X);
			Axis = FVector(1.0, 0.0, 0.0);
		}
		if (FMath::Abs(FirstTangent.Y) <= Smallest)
		{
			Smallest = FMath::Abs(FirstTangent.Y);
			Axis = FVector(0.0, 1.0, 0.0);
		}
		if (FMath::Abs(FirstTangent.Z) <= Smallest)
		{
			Axis = FVector(0.0, 0.0, 1.0);
		}

		const FVector Side = ThreeMath::Normalize(ThreeMath::Cross(FirstTangent, Axis));
		Frames.Normals.Add(ThreeMath::Cross(FirstTangent, Side));
		Frames.Binormals.Add(ThreeMath::Cross(FirstTangent, Frames.Normals[0]));

		for (int32 Index = 1; Index <= Segments; ++Index)
		{
			FVector Normal = Frames.Normals[Index - 1];
			const FVector Turn = ThreeMath::Cross(Frames.Tangents[Index - 1], Frames.Tangents[Index]);

			if (Turn.Size() > Epsilon)
			{
				const double Angle = FMath::Acos(FMath::Clamp(ThreeMath::Dot(Frames.Tangents[Index - 1], Frames.Tangents[Index]), -1.0, 1.0));
				Normal = ThreeMath::FMatrix4::RotationAxis(ThreeMath::Normalize(Turn), Angle).TransformPoint(Normal);
			}

			Frames.Normals.Add(Normal);
			Frames.Binormals.Add(ThreeMath::Cross(Frames.Tangents[Index], Normal));
		}

		if (bIsClosedFrames)
		{
			double Angle = FMath::Acos(FMath::Clamp(ThreeMath::Dot(Frames.Normals[0], Frames.Normals[Segments]), -1.0, 1.0)) / Segments;

			if (ThreeMath::Dot(Frames.Tangents[0], ThreeMath::Cross(Frames.Normals[0], Frames.Normals[Segments])) > 0.0)
			{
				Angle = -Angle;
			}

			for (int32 Index = 1; Index <= Segments; ++Index)
			{
				Frames.Normals[Index] = ThreeMath::FMatrix4::RotationAxis(Frames.Tangents[Index], Angle * Index).TransformPoint(Frames.Normals[Index]);
				Frames.Binormals[Index] = ThreeMath::Cross(Frames.Tangents[Index], Frames.Normals[Index]);
			}
		}

		return Frames;
	}
}
