#pragma once

#include "CoreMinimal.h"

struct FReferenceSkeleton;

/**
 * What a person near the lens does on their own, over the motion their track shares with others: where they look and
 * for how long, the eyes ahead of the head, the blinks, the breath, the mouth that opens to shout. Everything is a pure
 * function of the person and the show's time, so no two people do it together and every run shows the same.
 */
namespace Perihelion::PersonLife
{
	/**
	 * What one person does at one moment, angles in degrees.
	 */
	struct FMoment
	{
		/**
		 * How far the head is turned to the person's left of the way the body faces.
		 */
		double HeadYaw = 0.0;

		/**
		 * How far it is nodded down.
		 */
		double HeadPitch = 0.0;

		/**
		 * How far it is tilted to the person's left shoulder.
		 */
		double HeadRoll = 0.0;

		/**
		 * How far the eyes are turned to the person's left in the head.
		 */
		double EyeYaw = 0.0;

		/**
		 * How far they are turned down in it.
		 */
		double EyePitch = 0.0;

		/**
		 * How far the upper lids are closed, 0 to 1.
		 */
		double Lids = 0.0;

		/**
		 * How far the jaw is dropped, 0 to 1.
		 */
		double Jaw = 0.0;

		/**
		 * How far the chest is lifted by the breath, -1 to 1.
		 */
		double Breath = 0.0;

		/**
		 * How far the trunk leans to the person's left.
		 */
		double Lean = 0.0;
	};

	/**
	 * How far the eyes turn in the head at most, degrees.
	 */
	inline constexpr double EyeReach = 32.0;

	/**
	 * How far a person turns their head at most, degrees.
	 */
	inline constexpr double HeadReach = 62.0;

	/**
	 * What a person does at a time of the show. `StageYaw` says how far to their left of where the body faces the stage
	 * lies, degrees; `Excitement` how loud the moment is for them, 0 to 1: it opens mouths and keeps eyes on the stage.
	 */
	FMoment At(int32 Person, double ShowSeconds, double StageYaw, double Excitement);

	/**
	 * Lays such a moment over a pose of the crowd's skeleton.
	 */
	class FLaidOver
	{
	public:
		/**
		 * Finds the bones it moves in a mesh's reference skeleton; one that has none of a face's keeps its face still.
		 */
		explicit FLaidOver(const FReferenceSkeleton& Bones);

		/**
		 * Turns the bones of a pose, local transforms in the skeleton's order, from where the pose has them.
		 */
		void Apply(const FMoment& Moment, TArrayView<FTransform> Local) const;

	private:
		/**
		 * A bone it moves.
		 */
		struct FBone
		{
			/**
			 * Its index, or `INDEX_NONE` where the skeleton lacks it.
			 */
			int32 Index = INDEX_NONE;

			/**
			 * The rotation of the body's axes (x to its left, y the way it faces, z up) in the bone's parent, in the
			 * reference pose, which the parent carries with it.
			 */
			FQuat Body = FQuat::Identity;

			/**
			 * Its own rotation in its parent in the reference pose.
			 */
			FQuat Rest = FQuat::Identity;
		};

		/**
		 * Turns a bone about the body's axes, as its parent carries them, from where the pose has it.
		 */
		static void Turn(const FBone& Bone, const FQuat& Turned, TArrayView<FTransform> Local);

		/**
		 * Turns a bone of the face so from its rest, whatever the pose does with it: the person's own blink takes the
		 * place of their track's.
		 */
		static void Set(const FBone& Bone, const FQuat& Turned, TArrayView<FTransform> Local);

		/**
		 * The chest, which the breath lifts and the lean bends.
		 */
		FBone Chest;

		/**
		 * The lower of the spine's bones the lean is shared with.
		 */
		FBone Waist;

		/**
		 * The neck, which takes a part of the head's turn.
		 */
		FBone Neck;

		/**
		 * The head.
		 */
		FBone Head;

		/**
		 * The jaw.
		 */
		FBone Jaw;

		/**
		 * The eyeballs, left first.
		 */
		FBone Eyes[2];

		/**
		 * The upper lids, left first.
		 */
		FBone Lids[2];
	};
}
