#pragma once

#include "CoreMinimal.h"
#include "ReferenceSkeleton.h"
#include "Templates/ValueOrError.h"

#include "Crowd/PoseBuilder.h"

class UAnimSequence;
class USkeleton;

namespace Perihelion
{
	class FGeneratorContext;

	/**
	 * The bones the stand-ins' motions move, by their indices in the mannequins' skeleton; left side first in every
	 * pair.
	 */
	struct FStandInRig
	{
		int32 Pelvis = INDEX_NONE;
		int32 Spine[3] = {INDEX_NONE, INDEX_NONE, INDEX_NONE};
		int32 Neck = INDEX_NONE;
		int32 Head = INDEX_NONE;
		int32 UpperArm[2] = {INDEX_NONE, INDEX_NONE};
		int32 LowerArm[2] = {INDEX_NONE, INDEX_NONE};
		int32 Hand[2] = {INDEX_NONE, INDEX_NONE};
		int32 Knuckle[2] = {INDEX_NONE, INDEX_NONE};
		int32 IndexFinger[2] = {INDEX_NONE, INDEX_NONE};
		int32 LittleFinger[2] = {INDEX_NONE, INDEX_NONE};
		int32 Thigh[2] = {INDEX_NONE, INDEX_NONE};
		int32 Calf[2] = {INDEX_NONE, INDEX_NONE};
		int32 Foot[2] = {INDEX_NONE, INDEX_NONE};
		int32 Ball[2] = {INDEX_NONE, INDEX_NONE};
	};

	/**
	 * The rig of a skeleton, by the mannequin's bone names; a failure names the skeleton and the first bone missing.
	 */
	TValueOrError<FStandInRig, FString> FindStandInRig(const FReferenceSkeleton& Bones, const FString& Owner);

	/**
	 * The directions of a stand-in's component space, read from its reference pose: up, the way the body faces, and its
	 * left.
	 */
	struct FBodyAxes
	{
		FVector Up = FVector::UpVector;
		FVector Forward = FVector::ForwardVector;
		FVector Left = FVector::RightVector;

		/**
		 * The axes of a rig's reference pose: forward from the heel to the ball of the foot, left from the right
		 * shoulder to the left.
		 */
		static FBodyAxes Of(const FPoseBuilder& Rest, const FStandInRig& Rig);

		/**
		 * The axis a positive turn about bends the trunk forward.
		 */
		FVector BendAxis() const
		{
			return FVector::CrossProduct(Up, Forward);
		}
	};

	/**
	 * Each hand's rotation in its own frame (fingers, palm) in the reference pose, left first, so a hand can be turned
	 * to point its fingers and palm.
	 */
	void HandFrames(const FPoseBuilder& Rest, const FStandInRig& Rig, const FBodyAxes& Axes, FQuat (&Out)[2]);

	/**
	 * Where a hand goes and how it is turned: its target in component space, the elbow's pull, the direction of the
	 * fingers and of the palm.
	 */
	struct FHandAim
	{
		FVector Target = FVector::ZeroVector;
		FVector Pole = FVector::ZeroVector;
		FVector Fingers = FVector::ZeroVector;
		FVector Palm = FVector::ZeroVector;
	};

	/**
	 * Brings a hand to its aim: the arm's chain reaches the target by the engine's two-bone IK, the hand turns to the
	 * fingers' and palm's directions from its frame at rest (`HandFrames`).
	 */
	void AimHand(FPoseBuilder& Pose, const FStandInRig& Rig, int32 Side, const FHandAim& Aim, const FQuat& HandRest);

	/**
	 * A smooth bump of a phase in 0 to 1: 1 at 0, falling to 0 at the half, back to 1.
	 */
	double OnBeat(double Phase);

	/**
	 * The stand-ins' clips' frame rate: 15 frames to the score's beat.
	 */
	inline constexpr int32 ClipFramesPerSecond = 32;

	/**
	 * Records a clip of a number of the score's beats on a skeleton, a pose (local transforms) per frame from the
	 * function given each frame's beat, as an asset at a path.
	 */
	UAnimSequence& WriteClip(FGeneratorContext& Context, const FString& Path, USkeleton& Skeleton, int32 Beats, TFunctionRef<TArray<FTransform>(double Beat)> PoseAt);
}
