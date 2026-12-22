#include "Crowd/StandInRig.h"

#include "Animation/AnimData/IAnimationDataController.h"
#include "Animation/AnimSequence.h"
#include "Animation/Skeleton.h"

#include "Kernel/GeneratorContext.h"
#include "Score.h"

namespace Perihelion
{
	void AimHand(FPoseBuilder& Pose, const FStandInRig& Rig, const int32 Side, const FHandAim& Aim, const FQuat& HandRest)
	{
		Pose.Reach(Rig.UpperArm[Side], Rig.LowerArm[Side], Rig.Hand[Side], Aim.Target, Aim.Pole);
		Pose.SetComponentRotation(Rig.Hand[Side], Frame(Aim.Fingers, Aim.Palm) * HandRest);
	}

	double OnBeat(const double Phase)
	{
		return 0.5 + 0.5 * FMath::Cos(UE_TWO_PI * Phase);
	}

	UAnimSequence& WriteClip(FGeneratorContext& Context, const FString& Path, USkeleton& Skeleton, const int32 Beats, const TFunctionRef<TArray<FTransform>(double Beat)> PoseAt)
	{
		const FReferenceSkeleton& Bones = Skeleton.GetReferenceSkeleton();
		const int32 Frames = FMath::RoundToInt32(Beats * 60.0 / Score::Tempo * ClipFramesPerSecond);
		TArray<TArray<FTransform>> Poses;

		for (int32 Frame = 0; Frame <= Frames; ++Frame)
		{
			Poses.Add(PoseAt(static_cast<double>(Beats) * Frame / Frames));
		}

		UAnimSequence& Sequence = Context.NewAsset<UAnimSequence>(Path);
		Sequence.SetSkeleton(&Skeleton);
		IAnimationDataController& Controller = Sequence.GetController();
		Controller.InitializeModel();
		Controller.OpenBracket(FText::FromString(TEXT("Stand-in motion")), false);
		Controller.SetFrameRate(FFrameRate(ClipFramesPerSecond, 1), false);
		Controller.SetNumberOfFrames(FFrameNumber(Frames), false);

		for (int32 Bone = 0; Bone < Bones.GetNum(); ++Bone)
		{
			TArray<FVector3f> Positions;
			TArray<FQuat4f> Rotations;
			TArray<FVector3f> Scales;

			for (const TArray<FTransform>& Pose : Poses)
			{
				Positions.Add(FVector3f(Pose[Bone].GetTranslation()));
				Rotations.Add(FQuat4f(Pose[Bone].GetRotation()));
				Scales.Add(FVector3f(Pose[Bone].GetScale3D()));
			}

			const FName Name = Bones.GetBoneName(Bone);
			Controller.AddBoneCurve(Name, false);
			Controller.SetBoneTrackKeys(Name, Positions, Rotations, Scales, false);
		}

		Controller.NotifyPopulated();
		Controller.CloseBracket(false);

		return Sequence;
	}

	TValueOrError<FStandInRig, FString> FindStandInRig(const FReferenceSkeleton& Bones, const FString& Owner)
	{
		FStandInRig Rig;
		FString Missing;

		/**
		 * Looks a bone up by its name and keeps the name of the first one missing.
		 */
		const auto Find = [&Bones, &Missing](int32& Index, const TCHAR* Name) {
			Index = Bones.FindBoneIndex(Name);
			Missing = Index == INDEX_NONE && Missing.IsEmpty() ? FString(Name) : Missing;
		};
		const TCHAR* const Sides[2] = {TEXT("l"), TEXT("r")};

		Find(Rig.Pelvis, TEXT("pelvis"));
		Find(Rig.Spine[0], TEXT("spine_01"));
		Find(Rig.Spine[1], TEXT("spine_03"));
		Find(Rig.Spine[2], TEXT("spine_05"));
		Find(Rig.Neck, TEXT("neck_01"));
		Find(Rig.Head, TEXT("head"));

		for (int32 Side = 0; Side < 2; ++Side)
		{
			Find(Rig.UpperArm[Side], *FString::Printf(TEXT("upperarm_%s"), Sides[Side]));
			Find(Rig.LowerArm[Side], *FString::Printf(TEXT("lowerarm_%s"), Sides[Side]));
			Find(Rig.Hand[Side], *FString::Printf(TEXT("hand_%s"), Sides[Side]));
			Find(Rig.Knuckle[Side], *FString::Printf(TEXT("middle_01_%s"), Sides[Side]));
			Find(Rig.IndexFinger[Side], *FString::Printf(TEXT("index_01_%s"), Sides[Side]));
			Find(Rig.LittleFinger[Side], *FString::Printf(TEXT("pinky_01_%s"), Sides[Side]));
			Find(Rig.Thigh[Side], *FString::Printf(TEXT("thigh_%s"), Sides[Side]));
			Find(Rig.Calf[Side], *FString::Printf(TEXT("calf_%s"), Sides[Side]));
			Find(Rig.Foot[Side], *FString::Printf(TEXT("foot_%s"), Sides[Side]));
			Find(Rig.Ball[Side], *FString::Printf(TEXT("ball_%s"), Sides[Side]));
		}

		if (!Missing.IsEmpty())
		{
			return MakeError(FString::Printf(TEXT("The skeleton %s has no bone %s, which the stand-ins' motions move."), *Owner, *Missing));
		}

		return MakeValue(Rig);
	}

	FBodyAxes FBodyAxes::Of(const FPoseBuilder& Rest, const FStandInRig& Rig)
	{
		const FVector FootToBall = Rest.Where(Rig.Ball[0]) - Rest.Where(Rig.Foot[0]);
		const FVector Across = Rest.Where(Rig.UpperArm[0]) - Rest.Where(Rig.UpperArm[1]);
		FBodyAxes Axes;
		Axes.Forward = FVector(FootToBall.X, FootToBall.Y, 0.0).GetSafeNormal();
		Axes.Left = FVector(Across.X, Across.Y, 0.0).GetSafeNormal();

		return Axes;
	}

	void HandFrames(const FPoseBuilder& Rest, const FStandInRig& Rig, const FBodyAxes& Axes, FQuat (&Out)[2])
	{
		for (int32 Side = 0; Side < 2; ++Side)
		{
			// The hand's own frame in the reference pose: the fingers from the wrist to the knuckles, the palm the side
			// the fingers close toward (down, in the A pose).
			const FVector Wrist = Rest.Where(Rig.Hand[Side]);
			const FVector Fingers = (Rest.Where(Rig.Knuckle[Side]) - Wrist).GetSafeNormal();
			const FVector AcrossHand = (Rest.Where(Rig.IndexFinger[Side]) - Rest.Where(Rig.LittleFinger[Side])).GetSafeNormal();
			FVector Palm = FVector::CrossProduct(Fingers, AcrossHand).GetSafeNormal();
			Palm = FVector::DotProduct(Palm, Axes.Up) > 0.0 ? -Palm : Palm;
			Out[Side] = Frame(Fingers, Palm).Inverse() * Rest.Component[Rig.Hand[Side]].GetRotation();
		}
	}
}
