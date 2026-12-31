#include "Misc/AutomationTest.h"

#include "Animation/AnimSequence.h"
#include "Engine/SkeletalMesh.h"

#include "Crowd/LayeredPose.h"
#include "Performer/PerformerMotion.h"
#include "PerihelionCrowd.h"
#include "PerihelionPerformer.h"
#include "PropsLayout.h"
#include "Score/Music.h"
#include "StageSpace.h"
#include "Tests/BuiltInMusic.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the performer does at the decks and where their hands then are, posed on the performer
 * `npm run unreal:generate` saved under `Content/`: the spec runs after a generate.
 */
BEGIN_DEFINE_SPEC(FPerformerPoseSpec, "Perihelion.PerformerPose", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * A beat of the score at 128 beats a minute, seconds.
 */
static constexpr double Beat = 60.0 / 128.0;

/**
 * The desk's crowd state when the programmer leaves the crowd to the music.
 */
const Perihelion::FCrowdState FollowsMusic;

/**
 * The generated performer.
 */
UPerihelionPerformer* Performer = nullptr;

/**
 * Every bone's transform in the world at a show time, centimetres.
 */
TArray<FTransform> WorldTransforms(const double Seconds) const
{
	using namespace Perihelion;

	TArray<FPoseClip> Clips;

	for (const FPerihelionPerformerClip& Move : Performer->Moves)
	{
		Clips.Add({.Sequence = Move.Clip, .LoopBeats = Move.LoopBeats});
	}

	FLayeredPose Pose(MoveTemp(Clips), nullptr, Performer->ArmsMask, *Performer->Mesh);
	const FReferenceSkeleton& Skeleton = Performer->Mesh->GetRefSkeleton();
	TArray<FTransform> Bones;
	Bones.SetNum(Skeleton.GetNum());
	const TStaticArray<FPoseLayer, PerformerMotion::LayerCount> Layers = PerformerMotion::PoseAt(BuiltInMusic(), Seconds, FollowsMusic);
	Pose.Evaluate(MakeArrayView(Layers.GetData(), Layers.Num()), false, Bones);

	for (int32 Bone = 1; Bone < Bones.Num(); ++Bone)
	{
		Bones[Bone] = Bones[Bone] * Bones[Skeleton.GetParentIndex(Bone)];
	}

	for (FTransform& Bone : Bones)
	{
		Bone *= PerformerLayout::Root();
	}

	return Bones;
}

/**
 * Every bone's place in the world at a show time, centimetres.
 */
TArray<FVector> WorldBones(const double Seconds) const
{
	TArray<FVector> World;

	for (const FTransform& Bone : WorldTransforms(Seconds))
	{
		World.Add(Bone.GetLocation());
	}

	return World;
}

/**
 * The point between a body's ears in its head bone's space.
 */
static FVector EarsInHead(const USkeletalMesh& Mesh)
{
	const FReferenceSkeleton& Skeleton = Mesh.GetRefSkeleton();
	const int32 Head = Skeleton.FindBoneIndex(TEXT("head"));
	TArray<FTransform> Bones = Skeleton.GetRefBonePose();

	for (int32 Bone = 1; Bone < Bones.Num(); ++Bone)
	{
		Bones[Bone] = Bones[Bone] * Bones[Skeleton.GetParentIndex(Bone)];
	}

	// Where the head's form has its ears (`HeadForm.cpp`), from the head bone in the reference pose.
	return Bones[Head].InverseTransformPosition(Bones[Head].GetLocation() + FVector(0.0, 0.7, 4.7));
}

/**
 * Where a bone is in the world.
 */
FVector Where(const TArray<FVector>& World, const TCHAR* Bone) const
{
	const int32 Index = Performer->Mesh->GetRefSkeleton().FindBoneIndex(Bone);
	check(Index != INDEX_NONE);

	return World[Index];
}

/**
 * Where the tip of a hand's middle finger is, `l` or `r`: most of its middle bone's length past its last joint.
 */
FVector Fingertip(const TArray<FVector>& World, const TCHAR* Side) const
{
	const FVector Joint = Where(World, *FString::Printf(TEXT("middle_03_%s"), Side));

	return Joint + 0.8 * (Joint - Where(World, *FString::Printf(TEXT("middle_02_%s"), Side)));
}

END_DEFINE_SPEC(FPerformerPoseSpec)

void FPerformerPoseSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The moves"), [this]() {
		It(TEXT("ride a fader into each drop, nudge the jog wheel otherwise, and look up as the drop lands"), [this]() {
			TestTrue(TEXT("Beat 2 nudges the jog"), PerformerMotion::Decide(BuiltInMusic(), 2.5, FollowsMusic).Hands == EPerihelionPerformerMove::NudgeJog);
			TestTrue(TEXT("Beat 5 rides a fader"), PerformerMotion::Decide(BuiltInMusic(), 5.5, FollowsMusic).Hands == EPerihelionPerformerMove::RideFader);
			TestTrue(TEXT("Beat 8, the drop, looks up"), PerformerMotion::Decide(BuiltInMusic(), 8.5, FollowsMusic).bLooksUp);
			TestFalse(TEXT("Beat 2 looks down at the decks"), PerformerMotion::Decide(BuiltInMusic(), 2.5, FollowsMusic).bLooksUp);
		});

		It(TEXT("throw a hand up through the act's cheer, from beat 12.4 to 22.3, but not in act 1 nor with the energy held low"), [this]() {
			FCrowdState Still;
			Still.bIsEnergyHeld = true;
			Still.Energy = 0.0;
			TestTrue(TEXT("Act 0, beat 12.3"), PerformerMotion::Decide(BuiltInMusic(), 12.3, FollowsMusic).Hands != EPerihelionPerformerMove::HandUp);
			TestTrue(TEXT("Act 0, beat 12.5"), PerformerMotion::Decide(BuiltInMusic(), 12.5, FollowsMusic).Hands == EPerihelionPerformerMove::HandUp);
			TestTrue(TEXT("Act 0, beat 22.2"), PerformerMotion::Decide(BuiltInMusic(), 22.2, FollowsMusic).Hands == EPerihelionPerformerMove::HandUp);
			TestTrue(TEXT("Act 0, beat 22.4"), PerformerMotion::Decide(BuiltInMusic(), 22.4, FollowsMusic).Hands != EPerihelionPerformerMove::HandUp);
			TestTrue(TEXT("Act 1, beat 16"), PerformerMotion::Decide(BuiltInMusic(), 32.0 + 16.0, FollowsMusic).Hands != EPerihelionPerformerMove::HandUp);
			TestTrue(TEXT("Act 3, beat 16"), PerformerMotion::Decide(BuiltInMusic(), 96.0 + 16.0, FollowsMusic).Hands == EPerihelionPerformerMove::HandUp);
			TestTrue(TEXT("Act 0, beat 16, held still"), PerformerMotion::Decide(BuiltInMusic(), 16.0, Still).Hands != EPerihelionPerformerMove::HandUp);
		});

		It(TEXT("keep the hand up through what is left after the last whole beat of a music that ends in a cheer"), [this]() {
			// At 120 beats a minute it ends on beat 16.6.
			const FMusic Short({{.Beat = 0.0, .Tempo = 120.0}}, {{.Beats = 32, .PhraseBeats = 16, .Energy = 0.7, .DropBeat = 8.0, .bIsCheered = true}}, 8.3);

			for (const double Late : {15.9, 16.3})
			{
				TestTrue(FString::Printf(TEXT("Beat %.1f"), Late), PerformerMotion::Decide(Short, Late, FollowsMusic).Hands == EPerihelionPerformerMove::HandUp);
			}
		});

		It(TEXT("run down to a stop once the show is over, the hand back on the decks"), [this]() {
			FCrowdState Over;
			// In the first act's cheer.
			Over.EndSeconds = BuiltInMusic().SecondsAt(16.0);

			/**
			 * The groove's place some beats after the end.
			 */
			const auto Groove = [&Over](const double Beats) {
				return PerformerMotion::PoseAt(BuiltInMusic(), BuiltInMusic().SecondsAt(16.0 + Beats), Over)[static_cast<int32>(PerformerMotion::ELayer::Groove)].Beat;
			};

			TestTrue(TEXT("The hand is up before"), PerformerMotion::Decide(BuiltInMusic(), 15.9, Over).Hands == EPerihelionPerformerMove::HandUp);
			TestTrue(TEXT("And down after"), PerformerMotion::Decide(BuiltInMusic(), 16.0, Over).Hands == EPerihelionPerformerMove::NudgeJog);
			TestEqual(TEXT("It goes on without a jump, beats"), Groove(0.01) - Groove(-0.01), 0.02, 0.001);
			TestTrue(TEXT("Slower a beat later"), Groove(1.5) - Groove(1.0) < 0.4);
			TestEqual(TEXT("And has stopped after four, beats"), Groove(9.0) - Groove(4.0), 0.0, 1e-9);
		});

		It(TEXT("hold the same pose at the same time"), [this]() {
			for (const double Seconds : {0.0, 5.7, 18.5, 45.46})
			{
				const TStaticArray<FPoseLayer, PerformerMotion::LayerCount> First = PerformerMotion::PoseAt(BuiltInMusic(), Seconds, FollowsMusic);
				const TStaticArray<FPoseLayer, PerformerMotion::LayerCount> Second = PerformerMotion::PoseAt(BuiltInMusic(), Seconds, FollowsMusic);

				for (int32 Layer = 0; Layer < PerformerMotion::LayerCount; ++Layer)
				{
					TestTrue(FString::Printf(TEXT("Layer %d at %.2f s"), Layer, Seconds), First[Layer].Clip == Second[Layer].Clip && First[Layer].Beat == Second[Layer].Beat && First[Layer].Weight == Second[Layer].Weight);
				}
			}
		});
	});

	Describe(TEXT("The performer at the decks"), [this]() {
		BeforeEach([this]() {
			const FString Path = FString::Printf(TEXT("%s.%s"), *CrowdAssets::Path(PerformerAssets::Performer), PerformerAssets::Performer);
			Performer = LoadObject<UPerihelionPerformer>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet);
			TestTrue(*FString::Printf(TEXT("The performer %s with its body and moves (run `npm run unreal:generate`)"), *Path), Performer && Performer->Mesh && Performer->Moves.Num() == PerihelionPerformerMoveCount);
		});

		It(TEXT("stands on the booth's platform, a hand's breadth behind the desk"), [this]() {
			const FVector Stand = PerformerLayout::Stand();
			TestEqual(TEXT("Across"), Stand.X, 0.0, 0.01);
			TestEqual(TEXT("Along, the design sheet's"), Stand.Z, -3.325, 0.01);
		});

		// The key light, the gap columns' ring and the monitors all aim at the head the layout gives.
		It(TEXT("holds the head, between bars at the decks, where the layout says it is"), [this]() {
			if (!Performer || !Performer->Mesh)
			{
				return;
			}

			// The bar before the first drop's ride: hands on the decks, eyes down, over whole beats of the groove.
			constexpr int32 Moments = 32;
			FVector Ears = FVector::ZeroVector;

			for (int32 Moment = 0; Moment < Moments; ++Moment)
			{
				const TArray<FTransform> World = WorldTransforms((1.0 + 2.0 * Moment / Moments) * Beat);
				const int32 Head = Performer->Mesh->GetRefSkeleton().FindBoneIndex(TEXT("head"));
				Ears += World[Head].TransformPosition(EarsInHead(*Performer->Mesh)) / Moments;
			}

			const FVector Off = StageSpace::PlanPosition(Ears) - PropsLayout::PerformerHead();
			TestTrue(FString::Printf(TEXT("The point between the ears at %s, %.3f m from the layout's, under 0.02"), *StageSpace::PlanPosition(Ears).ToString(), Off.Size()), Off.Size() < 0.02);
		});

		It(TEXT("rides the fader with the right hand's fingers on its cap, within reach"), [this]() {
			if (!Performer || !Performer->Mesh)
			{
				return;
			}

			const TArray<FVector> World = WorldBones(5.5 * Beat);
			const FVector Cap = StageSpace::Position(PerformerLayout::ChannelFader(PerformerLayout::RiddenChannel));
			const double Off = FVector::Distance(Fingertip(World, TEXT("r")), Cap);
			TestTrue(FString::Printf(TEXT("The right fingertip %.1f cm from the fader's cap, which it rides a centimetre to and fro"), Off), Off < 3.0);

			const double Reach = FVector::Distance(Where(World, TEXT("upperarm_r")), Where(World, TEXT("hand_r")));
			const double Arm = FVector::Distance(Where(World, TEXT("upperarm_r")), Where(World, TEXT("lowerarm_r"))) + FVector::Distance(Where(World, TEXT("lowerarm_r")), Where(World, TEXT("hand_r")));
			TestTrue(FString::Printf(TEXT("A reach of %.1f cm within the arm's %.1f"), Reach, Arm), Reach < Arm - 0.5);
		});

		It(TEXT("keeps the left hand on the jog wheel"), [this]() {
			if (!Performer || !Performer->Mesh)
			{
				return;
			}

			for (const double Seconds : {2.5 * Beat, 5.5 * Beat, 16.0 * Beat})
			{
				const TArray<FVector> World = WorldBones(Seconds);
				const FVector Jog = StageSpace::Position(PerformerLayout::JogWheel(PerformerLayout::WorkedPlayer));
				const FVector Tip = Fingertip(World, TEXT("l"));
				const double Across = FVector::Dist2D(Tip, Jog);
				const double Above = Tip.Z - Jog.Z;
				TestTrue(FString::Printf(TEXT("At %.2f s the left fingertip %.1f cm across the jog's centre, within its radius"), Seconds, Across), Across < PerformerLayout::JogRadius(PerformerLayout::WorkedPlayer) * 100.0);
				TestTrue(FString::Printf(TEXT("At %.2f s the left fingertip %.1f cm above the jog"), Seconds, Above), Above > 0.0 && Above < 2.5);
			}
		});

		It(TEXT("throws the right hand over the head in the cheer"), [this]() {
			if (!Performer || !Performer->Mesh)
			{
				return;
			}

			const TArray<FVector> World = WorldBones(16.0 * Beat);
			TestTrue(FString::Printf(TEXT("The right hand %.0f cm over the head"), Where(World, TEXT("hand_r")).Z - Where(World, TEXT("head")).Z), Where(World, TEXT("hand_r")).Z > Where(World, TEXT("head")).Z);
		});
	});
}

#endif
