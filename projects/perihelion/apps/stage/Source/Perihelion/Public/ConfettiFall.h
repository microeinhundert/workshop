#pragma once

#include "CoreMinimal.h"

/**
 * The numbers the confetti's shaders share: their own file, so C++ and HLSL read the same.
 */
namespace Perihelion::ConfettiLayout
{
#include "ConfettiLayout.ush"
}

/**
 * How a piece of confetti goes from its barrel to where it lies: the very text the graphics card runs for every piece
 * (`Shaders/StageConfettiFall.ush`), compiled for the Specs and for what the game thread has to know of a shot.
 * Positions are the stage plan's, metres, times seconds since the shot.
 */
namespace Perihelion::ConfettiFall
{
	/**
	 * Where a piece is.
	 */
	struct FPiece
	{
		/**
		 * Its middle.
		 */
		FVector Place = FVector::ZeroVector;

		/**
		 * The step it landed with, 0 while it is in the air.
		 */
		int32 Landed = 0;
	};

	/**
	 * How a piece lies in the air or on the ground.
	 */
	struct FPose
	{
		/**
		 * Its middle.
		 */
		FVector Place = FVector::ZeroVector;

		/**
		 * Along its long side, of unit length.
		 */
		FVector Lengthwise = FVector::XAxisVector;

		/**
		 * Out of its face, of unit length.
		 */
		FVector Face = FVector::YAxisVector;

		/**
		 * How far it has settled onto the ground, 0 in the air to 1 as it lies.
		 */
		double Rests = 0.0;
	};

	/**
	 * How long one step of the fall is.
	 */
	PERIHELION_API double StepSeconds();

	/**
	 * What one barrel throws of a shot of so many pieces, kilograms: its share of the paper and film and the air the
	 * tank blows with it.
	 */
	PERIHELION_API double LoadOf(int32 Pieces);

	/**
	 * How far the slug of such a load has come along its aim.
	 */
	PERIHELION_API double WayAt(double Seconds, double Load);

	/**
	 * How the hall's air moves at a point.
	 */
	PERIHELION_API FVector AirAt(const FVector& Point, double Seconds);

	/**
	 * A piece as it leaves its barrel.
	 */
	PERIHELION_API FPiece Loaded(int32 Index);

	/**
	 * A piece one step on, `Step` steps after the shot, over ground whose height is given across and along the hall. A
	 * piece that lies stays as it is.
	 */
	PERIHELION_API FPiece Stepped(int32 Index, const FPiece& Piece, int32 Step, double Load, const TFunctionRef<double(double X, double Z)>& Ground);

	/**
	 * Where a piece that would go into a person of the audience goes instead, who stands at a foot and is so tall.
	 */
	PERIHELION_API FVector BesidePerson(const FVector& Before, const FVector& Next, const FVector& Foot, double Height);

	/**
	 * How a piece lies at a time, from where it is and the step it landed with.
	 */
	PERIHELION_API FPose PoseOf(int32 Index, const FPiece& Piece, double Load, double Seconds);

	/**
	 * Where a point of a piece is that lies so: `Along` its length and `Across` it from -0.5 to 0.5, on the bent slip
	 * it is.
	 */
	PERIHELION_API FVector PointOf(int32 Index, const FPose& Pose, double Along, double Across);

	/**
	 * Out of its face at such a point, of unit length.
	 */
	PERIHELION_API FVector FaceOf(int32 Index, const FPose& Pose, double Along, double Across);
}
