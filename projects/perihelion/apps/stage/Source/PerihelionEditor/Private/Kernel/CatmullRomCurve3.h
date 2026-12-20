#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/** How a Catmull-Rom curve spaces its knots, three.js's `curveType`. */
	enum class ECatmullRomType : uint8
	{
		/** Knots spaced by the square root of the distance between points: no cusps or self-intersections; three.js's default. */
		Centripetal,

		/** Knots spaced by the distance between points. */
		Chordal,

		/** Uniform knots with a tension. */
		Uniform,
	};

	/** The moving frame along a curve that three.js's `computeFrenetFrames` returns: one tangent, normal and binormal per division, the first and last included. */
	struct FFrenetFrames
	{
		TArray<FVector> Tangents;

		TArray<FVector> Normals;

		TArray<FVector> Binormals;
	};

	/**
	 * three.js's `CatmullRomCurve3` (r179) through points of the original, with the `Curve` base's arc-length parametrisation (200 divisions) and Frenet frames, so a tube along it reproduces the
	 * original's vertices.
	 */
	class FCatmullRomCurve3
	{
	public:
		/** The divisions three.js measures a curve's length with. */
		static constexpr int32 ArcLengthDivisions = 200;

		/** A curve through at least two points, open or closed, centripetal unless asked otherwise. */
		explicit FCatmullRomCurve3(TArray<FVector> Points, bool bIsClosed = false, ECatmullRomType Type = ECatmullRomType::Centripetal, double Tension = 0.5);

		/** The point at a parameter from 0 to 1, spaced by the points (three.js's `getPoint`). */
		FVector GetPoint(double Parameter) const;

		/** The point at a fraction of the curve's length (three.js's `getPointAt`). */
		FVector GetPointAt(double Fraction) const;

		/** The unit tangent at a fraction of the curve's length, from two points a ten-thousandth apart (three.js's `getTangentAt`). */
		FVector GetTangentAt(double Fraction) const;

		/** The curve's length, metres, measured over `ArcLengthDivisions` chords. */
		double GetLength() const;

		/** The frames at the given divisions of the curve's length; a closed curve's frames are twisted to meet. */
		FFrenetFrames ComputeFrenetFrames(int32 Segments, bool bIsClosedFrames) const;

		/** Whether the curve closes on itself. */
		bool IsClosed() const;

	private:
		/** The parameter at a fraction of the curve's length (three.js's `getUtoTmapping`). */
		double ParameterAt(double Fraction) const;

		/** The unit tangent at a parameter (three.js's `getTangent`). */
		FVector GetTangent(double Parameter) const;

		TArray<FVector> Points;

		bool bIsClosed = false;

		ECatmullRomType Type = ECatmullRomType::Centripetal;

		double Tension = 0.5;

		/** The cumulative chord lengths over `ArcLengthDivisions`, which the constructor measures once. */
		TArray<double> ArcLengths;
	};
}
