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
		/**
		 * The pelvis, which carries the whole body.
		 */
		int32 Pelvis = INDEX_NONE;

		/**
		 * The three spine bones a bend of the trunk is spread over, from the hips up.
		 */
		int32 Spine[3] = {INDEX_NONE, INDEX_NONE, INDEX_NONE};

		/**
		 * The neck.
		 */
		int32 Neck = INDEX_NONE;

		/**
		 * The head.
		 */
		int32 Head = INDEX_NONE;

		/**
		 * The upper arms, each at its shoulder.
		 */
		int32 UpperArm[2] = {INDEX_NONE, INDEX_NONE};

		/**
		 * The forearms, each at its elbow.
		 */
		int32 LowerArm[2] = {INDEX_NONE, INDEX_NONE};

		/**
		 * The hands, each at its wrist.
		 */
		int32 Hand[2] = {INDEX_NONE, INDEX_NONE};

		/**
		 * The middle fingers' first bones: the fingers point from the wrist to them.
		 */
		int32 Knuckle[2] = {INDEX_NONE, INDEX_NONE};

		/**
		 * The index fingers' first bones, which with the little fingers' say how the palm lies.
		 */
		int32 IndexFinger[2] = {INDEX_NONE, INDEX_NONE};

		/**
		 * The little fingers' first bones.
		 */
		int32 LittleFinger[2] = {INDEX_NONE, INDEX_NONE};

		/**
		 * The fingers' bones, each hand's thumb first, each finger from the hand out.
		 */
		int32 Fingers[2][5][3];

		/**
		 * The thighs, each at its hip.
		 */
		int32 Thigh[2] = {INDEX_NONE, INDEX_NONE};

		/**
		 * The calves, each at its knee.
		 */
		int32 Calf[2] = {INDEX_NONE, INDEX_NONE};

		/**
		 * The feet, each at its ankle.
		 */
		int32 Foot[2] = {INDEX_NONE, INDEX_NONE};

		/**
		 * The balls of the feet: the body faces from the ankle to them.
		 */
		int32 Ball[2] = {INDEX_NONE, INDEX_NONE};
	};

	/**
	 * The rig of a skeleton, by the mannequin's bone names; a failure names the skeleton and the first bone missing.
	 */
	TValueOrError<FStandInRig, FString> FindStandInRig(const FReferenceSkeleton& Bones, const FString& Owner);

	/**
	 * The directions of a stand-in's component space, read from its reference pose, each of length 1.
	 */
	struct FBodyAxes
	{
		/**
		 * From the feet to the head.
		 */
		FVector Up = FVector::UpVector;

		/**
		 * The way the body faces, level.
		 */
		FVector Forward = FVector::ForwardVector;

		/**
		 * Toward the body's own left hand.
		 */
		FVector Left = FVector::RightVector;

		/**
		 * The axes of a rig's reference pose: forward midway between the ways its two feet point, left from the
		 * right shoulder to the left.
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
	 * How a hand holds its fingers: the four from straight out, the thumb from where the reference pose has it.
	 */
	struct FGrip
	{
		/**
		 * How far the four fingers close toward the palm, degrees at the knuckle and at the joint beyond it, and two
		 * thirds of it at the last: a hand that hangs loose closes by about 20, a fist by 88.
		 */
		double Curl = 0.0;

		/**
		 * How much more each finger closes than the one before it, from the index to the little finger, degrees.
		 */
		double Roll = 0.0;

		/**
		 * How much more the little finger closes than that, to go round the edge of what the others lie behind,
		 * degrees.
		 */
		double Little = 0.0;

		/**
		 * How much more the index finger closes than the others, degrees; far below 0 it points.
		 */
		double Index = 0.0;

		/**
		 * How far the fingers spread, degrees from each to the next: 0 lays them side by side, as a hand that nobody
		 * thinks about holds them, and 8 is a hand flung open.
		 */
		double Spread = 0.0;

		/**
		 * How much farther the little finger lies from the others, to go round the edge of what they lie behind,
		 * degrees.
		 */
		double LittleAside = 0.0;

		/**
		 * How far the thumb closes over the palm, degrees at each joint.
		 */
		double Thumb = 0.0;

		/**
		 * How far the whole thumb lifts away from the palm's side, to lie along what the palm lies on, degrees.
		 */
		double ThumbLift = 0.0;
	};

	/**
	 * A grip a share of the way from one to another.
	 */
	FGrip Between(const FGrip& From, const FGrip& To, double Share);

	/**
	 * How a hand holds a phone (`CrowdAssets::PhoneInHand`): three fingers flat behind it, the little finger round one
	 * edge and the thumb over the other.
	 */
	inline constexpr FGrip PhoneGrip{.Curl = 0.0, .Little = 18.0, .Spread = 3.0, .LittleAside = 11.0, .Thumb = 18.0, .ThumbLift = 24.0};

	/**
	 * Closes and spreads the fingers of a hand that holds them as the reference pose does.
	 */
	void HoldFingers(FPoseBuilder& Pose, const FStandInRig& Rig, int32 Side, const FGrip& Grip);

	/**
	 * Where a hand goes and how it is turned, in component space, centimetres.
	 */
	struct FHandAim
	{
		/**
		 * Where the wrist goes.
		 */
		FVector Target = FVector::ZeroVector;

		/**
		 * The point the elbow is pulled toward.
		 */
		FVector Pole = FVector::ZeroVector;

		/**
		 * The direction the fingers point in, of any length.
		 */
		FVector Fingers = FVector::ZeroVector;

		/**
		 * The direction the palm faces, of any length; what of it runs along the fingers is left out.
		 */
		FVector Palm = FVector::ZeroVector;

		/**
		 * How the hand holds its fingers.
		 */
		FGrip Grip;
	};

	/**
	 * Brings a hand to its aim: the arm's chain reaches the target by the engine's two-bone IK, the hand turns to the
	 * fingers' and palm's directions from its frame at rest (`HandFrames`), and its fingers take
	 * their grip.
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
	UAnimSequence& WriteClip(FGeneratorContext& Context, const FString& Path, USkeleton& Skeleton, int32 Beats, const TFunctionRef<TArray<FTransform>(double Beat)>& PoseAt);
}
