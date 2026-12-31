#include "Misc/AutomationTest.h"

#include "Crowd/BodyVolumes.h"
#include "Crowd/CrowdContacts.h"
#include "Crowd/CrowdMotion.h"
#include "Crowd/CrowdPose.h"
#include "PerihelionCrowd.h"
#include "Score.h"
#include "Tests/BuiltInMusic.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

/**
 * How the crowd gets from one move to the next: every change a track of the floor makes at any
 * beat of the show, or while the desk holds the crowd's energy anywhere, takes the arms no
 * farther out than the two moves it joins, for which the settled crowd has the room. It reads
 * the crowd `npm run unreal:generate` saved under `Content/`, so it runs after a generate.
 */
BEGIN_DEFINE_SPEC(FCrowdChangesSpec, "Perihelion.CrowdChanges", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * How much farther than the two moves it joins a change may reach, centimetres: what a loose sleeve gives.
 */
static constexpr double Leeway = 3.0;

/**
 * How many moments of a change are looked at.
 */
static constexpr int32 MomentsPerChange = 32;

/**
 * A beat of the score, seconds.
 */
static constexpr double Beat = 60.0 / Perihelion::Score::Tempo;

/**
 * The generated crowd.
 */
UPerihelionCrowd* Crowd = nullptr;

/**
 * How far out the arms of a posed body come.
 */
struct FReach
{
	/**
	 * To either side of the body's middle, centimetres.
	 */
	double Aside = 0.0;

	/**
	 * Before it.
	 */
	double Ahead = 0.0;

	/**
	 * Takes another reach into this one.
	 */
	void Add(const FReach& Other)
	{
		Aside = FMath::Max(Aside, Other.Aside);
		Ahead = FMath::Max(Ahead, Other.Ahead);
	}

	/**
	 * Whether it comes no farther than the moves a change joins, but for the leeway.
	 */
	bool IsWithin(const FReach& Moves) const
	{
		return Aside <= Moves.Aside + Leeway && Ahead <= Moves.Ahead + Leeway;
	}

	/**
	 * The words for it.
	 */
	FString Words() const
	{
		return FString::Printf(TEXT("%.1f cm aside and %.1f ahead"), Aside, Ahead);
	}
};

/**
 * What poses the crowd's bodies and measures their arms.
 */
struct FMeasure
{
	/**
	 * The bodies.
	 */
	Perihelion::CrowdContacts::FBodies Bodies;

	/**
	 * What poses them.
	 */
	TUniquePtr<Perihelion::FCrowdPose> Poser;

	/**
	 * How many bodies the cast has.
	 */
	int32 BodyCount = 0;

	/**
	 * Reads a crowd.
	 */
	explicit FMeasure(const UPerihelionCrowd& Of) : Bodies(Of), Poser(Bodies.Poser()), BodyCount(Of.Bodies.Num())
	{
	}

	/**
	 * How far out the arms of every body of the cast come in a pose.
	 */
	FReach Of(const Perihelion::CrowdMotion::FTrackPose& Pose, const bool bHoldsPhone) const
	{
		using namespace Perihelion;

		TArray<FTransform> Bones;
		TArray<FPosedVolume> Posed;
		Bones.SetNum(Bodies.BoneCount());
		Bodies.Pose(*Poser, Pose, false, Bones);
		FReach Reach;

		for (int32 Body = 0; Body < BodyCount; ++Body)
		{
			const TArray<FBodyVolume>& Volumes = Bodies.Volumes(Body, bHoldsPhone);
			Posed.SetNum(Volumes.Num());
			BodyVolumes::Pose(Volumes, Bones, FTransform::Identity, Posed);

			for (int32 Index = 0; Index < Volumes.Num(); ++Index)
			{
				if (const EBodyPart Part = Volumes[Index].Part; Part != EBodyPart::UpperArm && Part != EBodyPart::Forearm && Part != EBodyPart::Hand && Part != EBodyPart::Phone)
				{
					continue;
				}

				for (const TPair<FVector3f, float>& End : {TPair<FVector3f, float>(Posed[Index].Start, Posed[Index].StartRadius), TPair<FVector3f, float>(Posed[Index].End, Posed[Index].EndRadius)})
				{
					Reach.Add({.Aside = FMath::Abs(End.Key.X) + End.Value, .Ahead = End.Key.Y + End.Value});
				}
			}
		}

		return Reach;
	}
};

/**
 * How far a move comes over a whole bar, from the beats of its layers in a pose on.
 */
static FReach OfMove(const FMeasure& Measure, const Perihelion::CrowdMotion::FTrackPose& Pose, const bool bHoldsPhone)
{
	FReach Reach;

	for (int32 Moment = 0; Moment < 4 * MomentsPerChange; ++Moment)
	{
		Perihelion::CrowdMotion::FTrackPose Moved = Pose;

		for (Perihelion::CrowdMotion::FLayerPose& Layer : Moved.Layers)
		{
			Layer.Beat += static_cast<double>(Moment) / MomentsPerChange;
		}

		Reach.Add(Measure.Of(Moved, bHoldsPhone));
	}

	return Reach;
}

/**
 * A body that bounces with one motion of the arms over it, at a beat and a weight.
 */
static Perihelion::CrowdMotion::FTrackPose PoseOf(const EPerihelionCrowdMotion Arms, const double AtBeat, const double Weight)
{
	using Perihelion::CrowdAssets::ELayer;

	Perihelion::CrowdMotion::FTrackPose Pose;
	Pose.Layers[static_cast<int32>(ELayer::Body)] = {.Motion = EPerihelionCrowdMotion::Bounce, .Beat = AtBeat, .Weight = 1.0};
	Pose.Layers[static_cast<int32>(ELayer::PreviousBody)] = {.Motion = EPerihelionCrowdMotion::Bounce, .Beat = AtBeat, .Weight = 0.0};
	Pose.Layers[static_cast<int32>(ELayer::FadingArms)] = {.Motion = Arms, .Beat = AtBeat, .Weight = 0.0};
	Pose.Layers[static_cast<int32>(ELayer::Arms)] = {.Motion = Arms, .Beat = AtBeat, .Weight = Weight};

	return Pose;
}

/**
 * A change of what the arms do, of their own or by the body that carries them: from
 * which body and which move over it to which, a move that does not show counted as none.
 */
using FChange = TTuple<int32, int32, int32, int32>;

/**
 * What the arms of a pose do, or `INDEX_NONE` where they follow the body.
 */
static int32 ArmsOf(const Perihelion::CrowdMotion::FTrackPose& Pose)
{
	const Perihelion::CrowdMotion::FLayerPose& Arms = Pose.Layer(Perihelion::CrowdAssets::ELayer::Arms);

	return Arms.Weight > 0.5 ? static_cast<int32>(Arms.Motion) : INDEX_NONE;
}

/**
 * The words for a motion.
 */
static FString NameOf(const int32 Motion)
{
	return Motion == INDEX_NONE ? FString(TEXT("nothing")) : StaticEnum<EPerihelionCrowdMotion>()->GetNameStringByValue(Motion);
}

END_DEFINE_SPEC(FCrowdChangesSpec)

void FCrowdChangesSpec::Define()
{
	using namespace Perihelion;
	using namespace Perihelion::CrowdMotion;
	using CrowdAssets::ELayer;

	BeforeEach([this]() {
		Crowd = LoadObject<UPerihelionCrowd>(nullptr, *FString::Printf(TEXT("%s.%s"), *CrowdAssets::Path(CrowdAssets::Crowd), CrowdAssets::Crowd), nullptr, LOAD_NoWarn | LOAD_Quiet);
		TestTrue(TEXT("The crowd (run `npm run unreal:generate`)"), Crowd && !Crowd->Bodies.IsEmpty() && Crowd->Motions.Num() == PerihelionCrowdMotionCount);
	});

	Describe(TEXT("A change from one move to another"), [this]() {
		It(TEXT("reaches no farther than the two, whichever track makes it at whichever beat"), [this]() {
			if (HasAnyErrors())
			{
				return;
			}

			const FMeasure Measure(*Crowd);
			TMap<FChange, int32> Seen;
			// How much farther than its moves the farthest change comes, centimetres.
			FReach Beyond{.Aside = -MAX_dbl, .Ahead = -MAX_dbl};
			TArray<FCrowdState> Desks = {FCrowdState()};

			for (int32 Step = 0; Step <= 20; ++Step)
			{
				Desks.Add({.bIsEnergyHeld = true, .Energy = 0.05 * Step});
			}

			for (int32 Track = 0; Track < TrackCount; ++Track)
			{
				const FTrackCharacter& Of = Character(Track);

				for (const FCrowdState& Desk : Desks)
				{
					const int32 Beats = Desk.bIsEnergyHeld ? Score::BeatsPerPhrase : FMath::RoundToInt32(Score::LoopSeconds / Beat);

					for (int32 Index = 1; Index < Beats; ++Index)
					{
						const double Heard = Index * Beat + HearingDelay(Of.Band);
						const FTrackPose Leaves = PoseAt(Of, BuiltInMusic(), Heard - 0.001, Desk);
						const FTrackPose Takes = PoseAt(Of, BuiltInMusic(), Heard + ArmsChangeBeats * Beat - 0.001, Desk);
						const FChange Change(static_cast<int32>(Leaves.Layer(ELayer::Body).Motion), ArmsOf(Leaves), static_cast<int32>(Takes.Layer(ELayer::Body).Motion), ArmsOf(Takes));

						// Each change three times: at other beats of the moves, and by a track of another timing.
						if ((Change.Get<0>() == Change.Get<2>() && Change.Get<1>() == Change.Get<3>()) || Seen.FindOrAdd(Change) >= 3)
						{
							continue;
						}

						++Seen[Change];
						FReach Moves = OfMove(Measure, Leaves, Of.bHoldsPhone);
						Moves.Add(OfMove(Measure, Takes, Of.bHoldsPhone));
						FReach Changing;

						for (int32 Moment = 0; Moment <= MomentsPerChange; ++Moment)
						{
							Changing.Add(Measure.Of(PoseAt(Of, BuiltInMusic(), Heard + ArmsChangeBeats * Beat * Moment / MomentsPerChange, Desk), Of.bHoldsPhone));
						}

						Beyond.Add({.Aside = Changing.Aside - Moves.Aside, .Ahead = Changing.Ahead - Moves.Ahead});
						const FString Name = FString::Printf(TEXT("%s over %s to %s over %s, track %d at beat %d%s"), *NameOf(Change.Get<1>()), *NameOf(Change.Get<0>()), *NameOf(Change.Get<3>()), *NameOf(Change.Get<2>()), Track, Index,
							*(Desk.bIsEnergyHeld ? FString::Printf(TEXT(" at an energy of %.2f"), Desk.Energy) : FString()));
						TestTrue(FString::Printf(TEXT("%s: %s, the moves %s"), *Name, *Changing.Words(), *Moves.Words()), Changing.IsWithin(Moves));
					}
				}
			}

			AddInfo(FString::Printf(TEXT("Of %d changes, the farthest beyond its moves: %s"), Seen.Num(), *Beyond.Words()));
			TestTrue(FString::Printf(TEXT("%d changes found"), Seen.Num()), Seen.Num() >= 10);
		});

		// Why a lift is recorded and not blended: the engine blends two poses joint by joint.
		It(TEXT("would reach farther if it were blended from the chest to over the head"), [this]() {
			if (HasAnyErrors())
			{
				return;
			}

			const FMeasure Measure(*Crowd);

			for (const EPerihelionCrowdMotion High : {EPerihelionCrowdMotion::HandsUp, EPerihelionCrowdMotion::FistUp, EPerihelionCrowdMotion::ClapHigh})
			{
				const EPerihelionCrowdMotion Lift = High == EPerihelionCrowdMotion::FistUp ? EPerihelionCrowdMotion::RaiseOne : EPerihelionCrowdMotion::RaiseBoth;
				FReach Moves = OfMove(Measure, PoseOf(High, 0.0, 0.0), false);
				Moves.Add(OfMove(Measure, PoseOf(High, 0.0, 1.0), false));
				FReach Blended;
				FReach Recorded;

				for (int32 Moment = 0; Moment <= MomentsPerChange; ++Moment)
				{
					const double Share = static_cast<double>(Moment) / MomentsPerChange;
					Blended.Add(Measure.Of(PoseOf(High, 0.0, Share), false));
					Recorded.Add(Measure.Of(PoseOf(Lift, Share, 1.0), false));
				}

				const FString Reaches = FString::Printf(TEXT("%s: the moves %s, blended %s, recorded %s"), *NameOf(static_cast<int32>(High)), *Moves.Words(), *Blended.Words(), *Recorded.Words());
				AddInfo(Reaches);
				TestFalse(FString::Printf(TEXT("%s: the blend keeps to its moves"), *Reaches), Blended.IsWithin(Moves));
				TestTrue(FString::Printf(TEXT("%s: the recorded lift keeps to its moves"), *Reaches), Recorded.IsWithin(Moves));
			}
		});
	});
}

#endif
