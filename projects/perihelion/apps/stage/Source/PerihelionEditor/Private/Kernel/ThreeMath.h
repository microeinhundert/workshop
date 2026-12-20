#pragma once

#include "CoreMinimal.h"

/**
 * The few pieces of three.js r179's math the kernel reproduces operation for operation, where Unreal's own would round differently: a vector's normalisation (`multiplyScalar(1 / length)`), its
 * cross product, and the 4×4 matrix with its normal matrix (`getNormalMatrix`: the inverse transpose of the upper 3×3, by three.js's own formulas).
 */
namespace Perihelion::ThreeMath
{
	/** three.js's `Vector3.normalize`: multiplies by the reciprocal of the length, leaving a zero vector as it is. */
	FVector Normalize(const FVector& Vector);

	/** three.js's `Vector3.crossVectors`. */
	FVector Cross(const FVector& Left, const FVector& Right);

	/** three.js's `Vector3.dot`. */
	double Dot(const FVector& Left, const FVector& Right);

	/** three.js's `Quaternion.setFromUnitVectors`: the shortest turn that carries one unit vector onto another, normalised. */
	FQuat FromUnitVectors(const FVector& From, const FVector& To);

	/** three.js's `Matrix3`, its elements in its own column-major order. */
	struct FMatrix3
	{
		/** The elements, column by column. */
		double Elements[9] = {1, 0, 0, 0, 1, 0, 0, 0, 1};

		/** `Vector3.applyNormalMatrix`: a normal through this matrix, normalised. */
		FVector TransformNormal(const FVector& Normal) const;
	};

	/** three.js's `Matrix4`, its elements in its own column-major order. */
	struct FMatrix4
	{
		/** The elements, column by column. */
		double Elements[16] = {1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1};

		/** three.js's `set`, which takes the elements row by row. */
		static FMatrix4 FromRows(double N11, double N12, double N13, double N14, double N21, double N22, double N23, double N24, double N31, double N32, double N33, double N34, double N41, double N42, double N43, double N44);

		/** `makeRotationX`. */
		static FMatrix4 RotationX(double Angle);

		/** `makeRotationY`. */
		static FMatrix4 RotationY(double Angle);

		/** `makeRotationZ`. */
		static FMatrix4 RotationZ(double Angle);

		/** `makeRotationAxis`, about a unit axis. */
		static FMatrix4 RotationAxis(const FVector& Axis, double Angle);

		/** `makeRotationFromQuaternion`. */
		static FMatrix4 RotationFromQuaternion(const FQuat& Rotation);

		/** `makeTranslation`. */
		static FMatrix4 Translation(const FVector& Offset);

		/** `makeScale`. */
		static FMatrix4 Scale(const FVector& Factors);

		/** `Vector3.applyMatrix4`: a point, divided by its w. */
		FVector TransformPoint(const FVector& Point) const;

		/** `Matrix3.getNormalMatrix(this)`: the inverse transpose of the upper 3×3, or zero where it has no inverse. */
		FMatrix3 NormalMatrix() const;
	};
}
