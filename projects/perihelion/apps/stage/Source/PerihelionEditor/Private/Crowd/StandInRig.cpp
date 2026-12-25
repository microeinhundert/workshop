#include "Crowd/StandInRig.h"

#include "Animation/AnimData/IAnimationDataController.h"
#include "Animation/AnimSequence.h"
#include "Animation/Skeleton.h"

#include "Kernel/GeneratorContext.h"
#include "Score.h"

namespace Perihelion
{
	FGrip Between(const FGrip& From, const FGrip& To, const double Share)
	{
		return {.Curl = FMath::Lerp(From.Curl, To.Curl, Share),
			.Roll = FMath::Lerp(From.Roll, To.Roll, Share),
			.Little = FMath::Lerp(From.Little, To.Little, Share),
			.Index = FMath::Lerp(From.Index, To.Index, Share),
			.Spread = FMath::Lerp(From.Spread, To.Spread, Share),
			.LittleAside = FMath::Lerp(From.LittleAside, To.LittleAside, Share),
			.Thumb = FMath::Lerp(From.Thumb, To.Thumb, Share),
			.ThumbLift = FMath::Lerp(From.ThumbLift, To.ThumbLift, Share)};
	}

	void HoldFingers(FPoseBuilder& Pose, const FStandInRig& Rig, const int32 Side, const FGrip& Grip)
	{
		const FVector Along = (Pose.Where(Rig.Knuckle[Side]) - Pose.Where(Rig.Hand[Side])).GetSafeNormal();
		const FVector Across = (Pose.Where(Rig.IndexFinger[Side]) - Pose.Where(Rig.LittleFinger[Side])).GetSafeNormal();
		// The palm is the side the resting fingers' tips hang toward.
		const FVector Hang = Pose.Where(Rig.Fingers[Side][2][2]) - Pose.Where(Rig.Knuckle[Side]);
		FVector Palm = FVector::CrossProduct(Across, Along).GetSafeNormal();
		Palm = FVector::DotProduct(Palm, Hang) < 0.0 ? -Palm : Palm;
		const FVector Hinge = FVector::CrossProduct(Along, Palm).GetSafeNormal();
		const FVector Beside = FVector::VectorPlaneProject(Across, Along).GetSafeNormal();
		const FVector Back = FVector::CrossProduct(Along, Beside);

		/**
		 * The way a finger's bone points: the bones of a finger lie along one axis of their own, from each to the next.
		 */
		const auto WayOf = [&Pose](const int32(&Joints)[3], const int32 Joint) {
			return Pose.Component[Joints[Joint]].TransformVectorNoScale(Pose.Bones.GetRefBonePose()[Joints[FMath::Min(Joint + 1, 2)]].GetTranslation());
		};

		for (int32 Finger = 1; Finger < 5; ++Finger)
		{
			const int32(&Joints)[3] = Rig.Fingers[Side][Finger];
			// The resting hand has its fingers fanned and bent, each finger by its own angle, so each is turned to
			// where the grip has it: angles added to the rest's make a claw.
			const FVector Rests = WayOf(Joints, 0);
			Pose.Turn(Joints[0], FQuat(Hinge, -FMath::Atan2(FVector::DotProduct(Rests, Palm), FVector::DotProduct(Rests, Along))));
			const FVector Straight = WayOf(Joints, 0);
			const double Fanned = FMath::Atan2(FVector::DotProduct(Straight, Beside), FVector::DotProduct(Straight, Along));
			Pose.Turn(Joints[0], FQuat(Back, FMath::DegreesToRadians(Grip.Spread * (2.5 - Finger) - (Finger == 4 ? Grip.LittleAside : 0.0)) - Fanned));
			const double Bend = FMath::DegreesToRadians(Grip.Curl + Grip.Roll * (Finger - 1) + (Finger == 1 ? Grip.Index : 0.0) + (Finger == 4 ? Grip.Little : 0.0));
			double Closed = 0.0;

			// The last joint follows the middle one at two thirds, as tendons make it.
			constexpr double Shares[3] = {0.95, 1.1, 0.7};

			for (int32 Joint = 0; Joint < 3; ++Joint)
			{
				Closed += Bend * Shares[Joint];
				const FVector Way = WayOf(Joints, Joint);
				const double Now = FMath::Atan2(FVector::DotProduct(Way, Palm), FVector::DotProduct(Way, Along));
				Pose.Turn(Joints[Joint], FQuat(Hinge, Closed - Now));
			}
		}

		// The thumb closes across the palm, about an axis between the fingers' way and the palm's.
		const FVector ThumbHinge = FVector::CrossProduct((Pose.Where(Rig.Fingers[Side][0][2]) - Pose.Where(Rig.Fingers[Side][0][0])).GetSafeNormal(), (Palm - Across).GetSafeNormal()).GetSafeNormal();

		for (int32 Joint = 0; Joint < 3; ++Joint)
		{
			Pose.Turn(Rig.Fingers[Side][0][Joint], FQuat(ThumbHinge, FMath::DegreesToRadians(Grip.Thumb * (Joint == 0 ? 0.6 : 1.0))));
		}

		Pose.Turn(Rig.Fingers[Side][0][0], FQuat(Hinge, FMath::DegreesToRadians(-Grip.ThumbLift)));
	}

	void AimHand(FPoseBuilder& Pose, const FStandInRig& Rig, const int32 Side, const FHandAim& Aim, const FQuat& HandRest)
	{
		Pose.Reach(Rig.UpperArm[Side], Rig.LowerArm[Side], Rig.Hand[Side], Aim.Target, Aim.Pole);

		// A hand aimed before lets go first: a grip closes the fingers from how they rest.
		for (const int32(&Finger)[3] : Rig.Fingers[Side])
		{
			for (const int32 Joint : Finger)
			{
				Pose.Local[Joint].SetRotation(Pose.Bones.GetRefBonePose()[Joint].GetRotation());
			}
		}

		Pose.SetComponentRotation(Rig.Hand[Side], Frame(Aim.Fingers, Aim.Palm) * HandRest);
		HoldFingers(Pose, Rig, Side, Aim.Grip);
	}

	double OnBeat(const double Phase)
	{
		return 0.5 + 0.5 * FMath::Cos(UE_TWO_PI * Phase);
	}

	UAnimSequence& WriteClip(FGeneratorContext& Context, const FString& Path, USkeleton& Skeleton, const int32 Beats, const TFunctionRef<TArray<FTransform>(double Beat)>& PoseAt)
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
		// Whoever poses a body by the clip in this run reads it as the stage will, compressed.
		Sequence.WaitOnExistingCompression();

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
			const TCHAR* const Fingers[] = {TEXT("thumb"), TEXT("index"), TEXT("middle"), TEXT("ring"), TEXT("pinky")};

			for (int32 Finger = 0; Finger < 5; ++Finger)
			{
				for (int32 Joint = 0; Joint < 3; ++Joint)
				{
					Find(Rig.Fingers[Side][Finger][Joint], *FString::Printf(TEXT("%s_%02d_%s"), Fingers[Finger], Joint + 1, Sides[Side]));
				}
			}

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
		// Both feet, since each turns its toes out.
		const FVector FootToBall = Rest.Where(Rig.Ball[0]) - Rest.Where(Rig.Foot[0]) + Rest.Where(Rig.Ball[1]) - Rest.Where(Rig.Foot[1]);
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
