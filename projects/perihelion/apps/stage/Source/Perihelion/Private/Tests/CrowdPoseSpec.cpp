#include "Misc/AutomationTest.h"

#include "Animation/MirrorDataTable.h"
#include "Engine/SkeletalMesh.h"

#include "Crowd/CrowdMotion.h"
#include "Crowd/CrowdPose.h"
#include "PerihelionCrowd.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The pose on the CPU of a person drawn in full, evaluated on the crowd `npm run unreal:generate` saved under
 * `Content/`: the spec runs after a generate.
 */
BEGIN_DEFINE_SPEC(FCrowdPoseSpec, "Perihelion.CrowdPose", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The generated crowd.
 */
UPerihelionCrowd* Crowd = nullptr;

/**
 * The phone holder's mesh of its first body, whose bones the cases read.
 */
USkeletalMesh* Mesh = nullptr;

/**
 * A track's pose: a body motion at a beat, and an arm motion over it at a weight.
 */
static Perihelion::CrowdMotion::FTrackPose PoseOf(const EPerihelionCrowdMotion Body, const EPerihelionCrowdMotion Arms, const double ArmsWeight, const double Beat)
{
	using Perihelion::CrowdAssets::ELayer;

	Perihelion::CrowdMotion::FTrackPose Pose;
	Pose.Layers[static_cast<int32>(ELayer::Body)] = {.Motion = Body, .Beat = Beat, .Weight = 1.0};
	Pose.Layers[static_cast<int32>(ELayer::PreviousBody)] = {.Motion = Body, .Beat = Beat, .Weight = 0.0};
	Pose.Layers[static_cast<int32>(ELayer::FadingArms)] = {.Motion = Arms, .Beat = Beat, .Weight = 0.0};
	Pose.Layers[static_cast<int32>(ELayer::Arms)] = {.Motion = Arms, .Beat = Beat, .Weight = ArmsWeight};

	return Pose;
}

/**
 * Every bone's transform in the mesh's space, centimetres, for a pose evaluated mirrored or not.
 */
TArray<FTransform> ComponentSpace(const Perihelion::CrowdMotion::FTrackPose& Pose, const bool bIsMirrored) const
{
	const FReferenceSkeleton& Skeleton = Mesh->GetRefSkeleton();
	TArray<FTransform> Bones;
	Bones.SetNum(Skeleton.GetNum());
	Perihelion::FCrowdPose Evaluator(*Crowd, *Mesh);
	Evaluator.Evaluate(Pose, bIsMirrored, Bones);

	for (int32 Bone = 1; Bone < Bones.Num(); ++Bone)
	{
		Bones[Bone] = Bones[Bone] * Bones[Skeleton.GetParentIndex(Bone)];
	}

	return Bones;
}

/**
 * Where a bone is in the mesh's space, centimetres.
 */
FVector Where(const TArray<FTransform>& Bones, const TCHAR* Bone) const
{
	const int32 Index = Mesh->GetRefSkeleton().FindBoneIndex(Bone);
	check(Index != INDEX_NONE);

	return Bones[Index].GetLocation();
}

/**
 * Whether a bone moves with the arms: a clavicle or anything below one.
 */
bool IsArm(const int32 Bone) const
{
	const FReferenceSkeleton& Skeleton = Mesh->GetRefSkeleton();

	for (int32 Up = Bone; Up != INDEX_NONE; Up = Skeleton.GetParentIndex(Up))
	{
		const FName Name = Skeleton.GetBoneName(Up);

		if (Name == TEXT("clavicle_l") || Name == TEXT("clavicle_r"))
		{
			return true;
		}
	}

	return false;
}

END_DEFINE_SPEC(FCrowdPoseSpec)

void FCrowdPoseSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		const FString Path = FString::Printf(TEXT("%s.%s"), *CrowdAssets::Path(CrowdAssets::Crowd), CrowdAssets::Crowd);
		Crowd = LoadObject<UPerihelionCrowd>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet);
		Mesh = Crowd && !Crowd->Bodies.IsEmpty() ? Crowd->Bodies[0].PhoneMesh.Get() : nullptr;
		TestNotNull(*FString::Printf(TEXT("The crowd %s and its first body's phone mesh (run `npm run unreal:generate`)"), *Path), Mesh);
	});

	Describe(TEXT("A person drawn in full"), [this]() {
		It(TEXT("raises the phone toward the face when the arm layer plays it, from the arm hanging at the side"), [this]() {
			if (!Mesh)
			{
				return;
			}

			const TArray<FTransform> Hanging = ComponentSpace(PoseOf(EPerihelionCrowdMotion::IdleSway, EPerihelionCrowdMotion::PhoneUp, 0.0, 2.0), false);
			const TArray<FTransform> Filming = ComponentSpace(PoseOf(EPerihelionCrowdMotion::IdleSway, EPerihelionCrowdMotion::PhoneUp, 1.0, 2.0), false);
			const double Chest = Where(Filming, TEXT("spine_05")).Z;
			TestTrue(FString::Printf(TEXT("The right hand hangs below the hips, %.0f cm under the chest"), Chest - Where(Hanging, TEXT("hand_r")).Z), Where(Hanging, TEXT("hand_r")).Z < Where(Hanging, TEXT("pelvis")).Z);
			TestTrue(FString::Printf(TEXT("The right hand filming, %.0f cm over the chest"), Where(Filming, TEXT("hand_r")).Z - Chest), Where(Filming, TEXT("hand_r")).Z > Chest);
		});

		It(TEXT("throws both hands over the head for hands up"), [this]() {
			if (!Mesh)
			{
				return;
			}

			const TArray<FTransform> Up = ComponentSpace(PoseOf(EPerihelionCrowdMotion::Bounce, EPerihelionCrowdMotion::HandsUp, 1.0, 1.0), false);
			const double Head = Where(Up, TEXT("head")).Z;

			for (const TCHAR* const Hand : {TEXT("hand_l"), TEXT("hand_r")})
			{
				TestTrue(FString::Printf(TEXT("%s, %.0f cm over the head"), Hand, Where(Up, Hand).Z - Head), Where(Up, Hand).Z > Head);
			}
		});

		It(TEXT("moves only the arms with the arm layer, the body as its own motion plays it"), [this]() {
			if (!Mesh)
			{
				return;
			}

			const TArray<FTransform> Without = ComponentSpace(PoseOf(EPerihelionCrowdMotion::Bounce, EPerihelionCrowdMotion::Cheer, 0.0, 1.25), false);
			const TArray<FTransform> With = ComponentSpace(PoseOf(EPerihelionCrowdMotion::Bounce, EPerihelionCrowdMotion::Cheer, 1.0, 1.25), false);
			int32 ArmsMoved = 0;

			for (int32 Bone = 0; Bone < With.Num(); ++Bone)
			{
				const double Moved = FVector::Dist(With[Bone].GetLocation(), Without[Bone].GetLocation());

				if (IsArm(Bone))
				{
					ArmsMoved += Moved > 1.0 ? 1 : 0;
				}
				else
				{
					TestTrue(FString::Printf(TEXT("%s moved %.3f cm"), *Mesh->GetRefSkeleton().GetBoneName(Bone).ToString(), Moved), Moved < 0.01);
				}
			}

			TestTrue(FString::Printf(TEXT("%d bones of the arms moved"), ArmsMoved), ArmsMoved > 10);
		});

		It(TEXT("mirrors a mirrored track left for right, as its instance plays it"), [this]() {
			if (!Mesh)
			{
				return;
			}

			const CrowdMotion::FTrackPose Clapping = PoseOf(EPerihelionCrowdMotion::Bounce, EPerihelionCrowdMotion::Clap, 1.0, 0.6);
			const TArray<FTransform> Plain = ComponentSpace(Clapping, false);
			const TArray<FTransform> Mirrored = ComponentSpace(Clapping, true);
			const int32 Axis = static_cast<int32>(Crowd->MirrorTable->MirrorAxis) - 1;

			for (const TPair<const TCHAR*, const TCHAR*> Pair : {TPair<const TCHAR*, const TCHAR*>(TEXT("hand_r"), TEXT("hand_l")), TPair<const TCHAR*, const TCHAR*>(TEXT("foot_l"), TEXT("foot_r"))})
			{
				FVector Reflected = Where(Plain, Pair.Key);
				Reflected[Axis] = -Reflected[Axis];
				TestTrue(FString::Printf(TEXT("%s mirrored onto %s, %.2f cm off"), Pair.Key, Pair.Value, FVector::Dist(Where(Mirrored, Pair.Value), Reflected)), FVector::Dist(Where(Mirrored, Pair.Value), Reflected) < 0.5);
			}
		});
	});
}

#endif
