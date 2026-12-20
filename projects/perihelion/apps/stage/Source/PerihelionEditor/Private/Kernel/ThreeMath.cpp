#include "Kernel/ThreeMath.h"

namespace Perihelion::ThreeMath
{
	FVector Normalize(const FVector& Vector)
	{
		const double Length = FMath::Sqrt(Vector.X * Vector.X + Vector.Y * Vector.Y + Vector.Z * Vector.Z);
		const double Scale = 1.0 / (Length != 0.0 ? Length : 1.0);

		return FVector(Vector.X * Scale, Vector.Y * Scale, Vector.Z * Scale);
	}

	FVector Cross(const FVector& Left, const FVector& Right)
	{
		return FVector(Left.Y * Right.Z - Left.Z * Right.Y, Left.Z * Right.X - Left.X * Right.Z, Left.X * Right.Y - Left.Y * Right.X);
	}

	double Dot(const FVector& Left, const FVector& Right)
	{
		return Left.X * Right.X + Left.Y * Right.Y + Left.Z * Right.Z;
	}

	FQuat FromUnitVectors(const FVector& From, const FVector& To)
	{
		double W = Dot(From, To) + 1.0;
		double X = 0.0;
		double Y = 0.0;
		double Z = 0.0;

		if (W < 1e-8)
		{
			W = 0.0;

			if (FMath::Abs(From.X) > FMath::Abs(From.Z))
			{
				X = -From.Y;
				Y = From.X;
			}
			else
			{
				Y = -From.Z;
				Z = From.Y;
			}
		}
		else
		{
			X = From.Y * To.Z - From.Z * To.Y;
			Y = From.Z * To.X - From.X * To.Z;
			Z = From.X * To.Y - From.Y * To.X;
		}

		const double Length = FMath::Sqrt(X * X + Y * Y + Z * Z + W * W);

		if (Length == 0.0)
		{
			return FQuat(0.0, 0.0, 0.0, 1.0);
		}

		const double Scale = 1.0 / Length;

		return FQuat(X * Scale, Y * Scale, Z * Scale, W * Scale);
	}

	FVector FMatrix3::TransformNormal(const FVector& Normal) const
	{
		const double* const E = Elements;

		return Normalize(FVector(E[0] * Normal.X + E[3] * Normal.Y + E[6] * Normal.Z, E[1] * Normal.X + E[4] * Normal.Y + E[7] * Normal.Z, E[2] * Normal.X + E[5] * Normal.Y + E[8] * Normal.Z));
	}

	FMatrix4 FMatrix4::FromRows(const double N11, const double N12, const double N13, const double N14, const double N21, const double N22, const double N23, const double N24, const double N31, const double N32, const double N33, const double N34,
		const double N41, const double N42, const double N43, const double N44)
	{
		FMatrix4 Matrix;
		double* const E = Matrix.Elements;

		E[0] = N11;
		E[4] = N12;
		E[8] = N13;
		E[12] = N14;
		E[1] = N21;
		E[5] = N22;
		E[9] = N23;
		E[13] = N24;
		E[2] = N31;
		E[6] = N32;
		E[10] = N33;
		E[14] = N34;
		E[3] = N41;
		E[7] = N42;
		E[11] = N43;
		E[15] = N44;

		return Matrix;
	}

	FMatrix4 FMatrix4::RotationX(const double Angle)
	{
		const double C = FMath::Cos(Angle);
		const double S = FMath::Sin(Angle);

		return FromRows(1, 0, 0, 0, 0, C, -S, 0, 0, S, C, 0, 0, 0, 0, 1);
	}

	FMatrix4 FMatrix4::RotationY(const double Angle)
	{
		const double C = FMath::Cos(Angle);
		const double S = FMath::Sin(Angle);

		return FromRows(C, 0, S, 0, 0, 1, 0, 0, -S, 0, C, 0, 0, 0, 0, 1);
	}

	FMatrix4 FMatrix4::RotationZ(const double Angle)
	{
		const double C = FMath::Cos(Angle);
		const double S = FMath::Sin(Angle);

		return FromRows(C, -S, 0, 0, S, C, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
	}

	FMatrix4 FMatrix4::RotationAxis(const FVector& Axis, const double Angle)
	{
		const double C = FMath::Cos(Angle);
		const double S = FMath::Sin(Angle);
		const double T = 1.0 - C;
		const double X = Axis.X;
		const double Y = Axis.Y;
		const double Z = Axis.Z;
		const double Tx = T * X;
		const double Ty = T * Y;

		return FromRows(Tx * X + C, Tx * Y - S * Z, Tx * Z + S * Y, 0, Tx * Y + S * Z, Ty * Y + C, Ty * Z - S * X, 0, Tx * Z - S * Y, Ty * Z + S * X, T * Z * Z + C, 0, 0, 0, 0, 1);
	}

	FMatrix4 FMatrix4::RotationFromQuaternion(const FQuat& Rotation)
	{
		const double X = Rotation.X;
		const double Y = Rotation.Y;
		const double Z = Rotation.Z;
		const double W = Rotation.W;
		const double X2 = X + X;
		const double Y2 = Y + Y;
		const double Z2 = Z + Z;
		const double Xx = X * X2;
		const double Xy = X * Y2;
		const double Xz = X * Z2;
		const double Yy = Y * Y2;
		const double Yz = Y * Z2;
		const double Zz = Z * Z2;
		const double Wx = W * X2;
		const double Wy = W * Y2;
		const double Wz = W * Z2;

		FMatrix4 Matrix;
		double* const E = Matrix.Elements;

		E[0] = (1.0 - (Yy + Zz)) * 1.0;
		E[1] = (Xy + Wz) * 1.0;
		E[2] = (Xz - Wy) * 1.0;
		E[3] = 0.0;
		E[4] = (Xy - Wz) * 1.0;
		E[5] = (1.0 - (Xx + Zz)) * 1.0;
		E[6] = (Yz + Wx) * 1.0;
		E[7] = 0.0;
		E[8] = (Xz + Wy) * 1.0;
		E[9] = (Yz - Wx) * 1.0;
		E[10] = (1.0 - (Xx + Yy)) * 1.0;
		E[11] = 0.0;
		E[12] = 0.0;
		E[13] = 0.0;
		E[14] = 0.0;
		E[15] = 1.0;

		return Matrix;
	}

	FMatrix4 FMatrix4::Translation(const FVector& Offset)
	{
		return FromRows(1, 0, 0, Offset.X, 0, 1, 0, Offset.Y, 0, 0, 1, Offset.Z, 0, 0, 0, 1);
	}

	FMatrix4 FMatrix4::Scale(const FVector& Factors)
	{
		return FromRows(Factors.X, 0, 0, 0, 0, Factors.Y, 0, 0, 0, 0, Factors.Z, 0, 0, 0, 0, 1);
	}

	FVector FMatrix4::TransformPoint(const FVector& Point) const
	{
		const double* const E = Elements;
		const double W = 1.0 / (E[3] * Point.X + E[7] * Point.Y + E[11] * Point.Z + E[15]);

		return FVector((E[0] * Point.X + E[4] * Point.Y + E[8] * Point.Z + E[12]) * W, (E[1] * Point.X + E[5] * Point.Y + E[9] * Point.Z + E[13]) * W, (E[2] * Point.X + E[6] * Point.Y + E[10] * Point.Z + E[14]) * W);
	}

	FMatrix3 FMatrix4::NormalMatrix() const
	{
		// three.js takes the upper 3×3, inverts it by cofactors and transposes it, each in its own rounding order.
		const double* const M = Elements;
		const double N11 = M[0];
		const double N21 = M[1];
		const double N31 = M[2];
		const double N12 = M[4];
		const double N22 = M[5];
		const double N32 = M[6];
		const double N13 = M[8];
		const double N23 = M[9];
		const double N33 = M[10];

		const double T11 = N33 * N22 - N32 * N23;
		const double T12 = N32 * N13 - N33 * N12;
		const double T13 = N23 * N12 - N22 * N13;
		const double Determinant = N11 * T11 + N21 * T12 + N31 * T13;

		FMatrix3 Normal;
		double* const E = Normal.Elements;

		if (Determinant == 0.0)
		{
			for (double& Element : Normal.Elements)
			{
				Element = 0.0;
			}

			return Normal;
		}

		const double Inverse = 1.0 / Determinant;

		// The inverse, column by column, then transposed.
		const double I0 = T11 * Inverse;
		const double I1 = (N31 * N23 - N33 * N21) * Inverse;
		const double I2 = (N32 * N21 - N31 * N22) * Inverse;
		const double I3 = T12 * Inverse;
		const double I4 = (N33 * N11 - N31 * N13) * Inverse;
		const double I5 = (N31 * N12 - N32 * N11) * Inverse;
		const double I6 = T13 * Inverse;
		const double I7 = (N21 * N13 - N23 * N11) * Inverse;
		const double I8 = (N22 * N11 - N21 * N12) * Inverse;

		E[0] = I0;
		E[1] = I3;
		E[2] = I6;
		E[3] = I1;
		E[4] = I4;
		E[5] = I7;
		E[6] = I2;
		E[7] = I5;
		E[8] = I8;

		return Normal;
	}
}
