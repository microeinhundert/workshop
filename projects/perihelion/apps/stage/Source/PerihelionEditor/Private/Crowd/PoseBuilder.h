#pragma once

#include "CoreMinimal.h"
#include "ReferenceSkeleton.h"

namespace Perihelion
{
	/**
	 * A pose of a skeleton as a stand-in's motion builds it: local transforms, and component transforms kept in step.
	 */
	class FPoseBuilder
	{
	public:
		/**
		 * The skeleton's reference pose.
		 */
		explicit FPoseBuilder(const FReferenceSkeleton& InBones);

		/**
		 * Recomputes every component transform from the local ones.
		 */
		void Refresh();

		/**
		 * Turns a bone in component space by a rotation, its children with it.
		 */
		void Turn(int32 Bone, const FQuat& Delta);

		/**
		 * Sets a bone's rotation in component space, its children with it.
		 */
		void SetComponentRotation(int32 Bone, const FQuat& Rotation);

		/**
		 * Moves a bone in component space, its children with it.
		 */
		void Move(int32 Bone, const FVector& Offset);

		/**
		 * Bends a chain of three bones (a shoulder, an elbow, a wrist; a hip, a knee, an ankle) so its end reaches a
		 * target, the middle joint pulled toward a pole, by the engine's two-bone IK (`AnimationCore::SolveTwoBoneIK`)
		 * without stretching: a target beyond the chain's reach is reached toward as far as the chain goes.
		 */
		void Reach(int32 Root, int32 Middle, int32 End, const FVector& Target, const FVector& Pole);

		/**
		 * Where a bone is in component space.
		 */
		FVector Where(const int32 Bone) const
		{
			return Component[Bone].GetLocation();
		}

		/**
		 * The skeleton posed, which has to outlive the pose.
		 */
		const FReferenceSkeleton& Bones;

		/**
		 * Each bone's transform in its parent's space, centimetres; after writing one, `Refresh`.
		 */
		TArray<FTransform> Local;

		/**
		 * Each bone's transform in component space, centimetres.
		 */
		TArray<FTransform> Component;
	};

	/**
	 * An orthonormal frame from a direction and a second one near its normal, as a rotation whose x is the first and z
	 * the second.
	 */
	FQuat Frame(const FVector& Along, const FVector& Normal);
}
