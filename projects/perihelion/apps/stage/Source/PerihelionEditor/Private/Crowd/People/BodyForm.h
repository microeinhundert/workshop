#pragma once

#include "CoreMinimal.h"

#include "Crowd/People/HeadForm.h"

/**
 * A person's body as one form over the joints of the crowd's skeleton in its reference pose: trunk, arms, hands, legs
 * and head, in an ordinary adult's measures rather than a hero's. The joints decide where a limb runs, so the form
 * moves with the skeleton wherever its skin weights take it.
 */
namespace Perihelion::BodyForm
{
	/**
	 * The fingers of a hand, thumb first, in the order of their joints here.
	 */
	inline constexpr int32 FingerCount = 5;

	/**
	 * The points of a finger: its knuckle or the thumb's root, its two further joints, and its tip.
	 */
	inline constexpr int32 FingerPointCount = 4;

	/**
	 * Where the joints of a skeleton in its reference pose lie, component space, centimetres: x to the body's left, y
	 * the way it faces, z up. The limbs are the left's; the right is its mirror image.
	 */
	struct FJoints
	{
		/**
		 * The head's.
		 */
		FVector Head = FVector::ZeroVector;

		/**
		 * The shoulder's.
		 */
		FVector Shoulder = FVector::ZeroVector;

		/**
		 * The elbow's.
		 */
		FVector Elbow = FVector::ZeroVector;

		/**
		 * The wrist's.
		 */
		FVector Wrist = FVector::ZeroVector;

		/**
		 * The fingers', thumb to little finger, each from the hand out to its tip.
		 */
		FVector Fingers[FingerCount][FingerPointCount];

		/**
		 * The hip's.
		 */
		FVector Hip = FVector::ZeroVector;

		/**
		 * The knee's.
		 */
		FVector Knee = FVector::ZeroVector;

		/**
		 * The ankle's.
		 */
		FVector Ankle = FVector::ZeroVector;

		/**
		 * The ball of the foot's.
		 */
		FVector Toes = FVector::ZeroVector;
	};

	/**
	 * What tells one body from another.
	 */
	struct FShape
	{
		/**
		 * The head's own shape.
		 */
		HeadForm::FShape Head;

		/**
		 * How far the body is a woman's, 0 to 1: a narrower waist and shoulders, broader hips, breasts, finer limbs.
		 */
		double Feminine = 0.0;

		/**
		 * How heavy the body is, about 0 for an average one: the belly, the flanks and the limbs fill with it, and
		 * below 0 thin out, a share of their thickness.
		 */
		double Weight = 0.0;
	};

	/**
	 * Where the head's own frame (`HeadForm`) has its origin, between the ear canals, component space, centimetres.
	 */
	FVector HeadOrigin(const FJoints& Joints);

	/**
	 * How far a point lies outside the trunk, the shoulders and the legs, what the clothes hang on, centimetres.
	 */
	double TrunkDistance(const FJoints& Joints, const FShape& Shape, const FVector& Point);

	/**
	 * How far a point lies outside the arms down to the wrists, centimetres.
	 */
	double ArmDistance(const FJoints& Joints, const FShape& Shape, const FVector& Point);

	/**
	 * How far a point lies outside the legs down to the ankles, centimetres.
	 */
	double LegDistance(const FJoints& Joints, const FShape& Shape, const FVector& Point);

	/**
	 * How far a point lies outside the whole body, head and hands included and the feet left out, centimetres.
	 */
	double Distance(const FJoints& Joints, const FShape& Shape, const FVector& Point);
}
