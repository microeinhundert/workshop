#include "Misc/AutomationTest.h"

#include "Animation/AnimSequence.h"
#include "Engine/SkeletalMesh.h"

#include "Crowd/BodyVolumes.h"
#include "Crowd/CrowdContacts.h"
#include "Crowd/CrowdLayout.h"
#include "Crowd/CrowdMotion.h"
#include "Crowd/CrowdPose.h"
#include "Crowd/CrowdStanding.h"
#include "PerihelionCrowd.h"
#include "PropsLayout.h"
#include "Score.h"
#include "StageSpace.h"
#include "Tests/BuiltInMusic.h"
#include "Views.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the crowd keeps as its people are settled out of each other: as many of them, as dense,
 * as varied, nobody beside their double or in step with whom they could touch. It reads the
 * crowd `npm run unreal:generate` saved under `Content/`: the spec runs after a generate.
 */
BEGIN_DEFINE_SPEC(FCrowdSettlementSpec, "Perihelion.CrowdSettlement", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The generated crowd.
 */
UPerihelionCrowd* Crowd = nullptr;

/**
 * The crowd as the layout lays it.
 */
Perihelion::FStandingCrowd Laid;

/**
 * The crowd as it stands.
 */
Perihelion::FStandingCrowd Stands;

/**
 * How many people of a crowd stand on a square metre of the middle 30 m of the floor, between two depths.
 */
static double DensityIn(const Perihelion::FStandingCrowd& Floor, const double Front, const double Back)
{
	int32 Count = 0;

	for (const Perihelion::CrowdLayout::FPerson& Person : Floor.People)
	{
		Count += !Person.bIsWorking && FMath::Abs(Person.Position.X) < 15.0 && Person.Position.Z >= Front && Person.Position.Z < Back ? 1 : 0;
	}

	return Count / (30.0 * (Back - Front));
}

/**
 * How far apart two people stand on the floor, metres.
 */
static double Apart(const Perihelion::CrowdLayout::FPerson& First, const Perihelion::CrowdLayout::FPerson& Second)
{
	return FVector2D::Distance(FVector2D(First.Position.X, First.Position.Z), FVector2D(Second.Position.X, Second.Position.Z));
}

/**
 * A person's bars, posed where they stand at a moment of the show.
 */
static TArray<Perihelion::FPosedVolume> PosedAt(const Perihelion::CrowdContacts::FBodies& Bodies, Perihelion::FCrowdPose& Poser, const Perihelion::FStandingCrowd& Floor, const UPerihelionCrowd& Crowd, const int32 Index, const double Seconds)
{
	using namespace Perihelion;

	const CrowdLayout::FPerson& Person = Floor.People[Index];
	const CrowdMotion::FTrackCharacter& Character = CrowdMotion::Character(Floor.Tracks[Index]);
	const TConstArrayView<FBodyVolume> Volumes = Bodies.Volumes(Person.Body, Person.bHoldsPhone);
	TArray<FTransform> Bones;
	TArray<FPosedVolume> Posed;
	Bones.SetNum(Bodies.BoneCount());
	Posed.SetNum(Volumes.Num());
	Bodies.Pose(Poser, CrowdMotion::PoseAt(Character, BuiltInMusic(), Seconds, FCrowdState()), Character.bIsMirrored, Bones);
	BodyVolumes::Pose(Volumes, Bones, FStandingCrowd::Placement(Person, Crowd), Posed);

	return Posed;
}

END_DEFINE_SPEC(FCrowdSettlementSpec)

void FCrowdSettlementSpec::Define()
{
	using namespace Perihelion;
	using CrowdAssets::ELayer;
	using CrowdLayout::FPerson;

	BeforeEach([this]() {
		Crowd = LoadObject<UPerihelionCrowd>(nullptr, *FString::Printf(TEXT("%s.%s"), *CrowdAssets::Path(CrowdAssets::Crowd), CrowdAssets::Crowd), nullptr, LOAD_NoWarn | LOAD_Quiet);

		if (TestNotNull(TEXT("The crowd (run `npm run unreal:generate`)"), Crowd))
		{
			Laid = FStandingCrowd::Laid(*Crowd);
			Stands = FStandingCrowd::Of(*Crowd);
		}
	});

	Describe(TEXT("The settled crowd"), [this]() {
		It(TEXT("is everybody the layout laid, within a step or two of where it laid them"), [this]() {
			if (!Crowd || !TestEqual(TEXT("Places"), Crowd->Places.Num(), Laid.People.Num() - 4))
			{
				return;
			}

			double Sum = 0.0;
			double Farthest = 0.0;

			for (int32 Index = 0; Index < Crowd->Places.Num(); ++Index)
			{
				const double Moved = Apart(Laid.People[Index], Stands.People[Index]);
				Sum += Moved;
				Farthest = FMath::Max(Farthest, Moved);
			}

			TestTrue(FString::Printf(TEXT("%.2f m on average, at most 0.25"), Sum / Crowd->Places.Num()), Sum / Crowd->Places.Num() <= 0.25);
			TestTrue(FString::Printf(TEXT("%.2f m at most, no more than 1.75"), Farthest), Farthest <= 1.75);
		});

		It(TEXT("stands as dense as it was laid, at the barrier, in the middle and at the back"), [this]() {
			for (const TPair<double, double> Depths : {TPair<double, double>(6.8, 11.0), TPair<double, double>(30.0, 40.0), TPair<double, double>(60.0, 70.0)})
			{
				const double Before = DensityIn(Laid, Depths.Key, Depths.Value);
				const double After = DensityIn(Stands, Depths.Key, Depths.Value);
				TestTrue(FString::Printf(TEXT("%.2f a square metre from %.0f to %.0f m, laid at %.2f"), After, Depths.Key, Depths.Value, Before), FMath::Abs(After / Before - 1.0) < 0.03);
			}

			TestTrue(TEXT("The barrier's 2.5 a square metre"), DensityIn(Stands, 6.8, 11.0) >= 2.5);
		});

		It(TEXT("stands no one beside their double, nor in step with someone they could touch"), [this]() {
			int32 Doubles = 0;
			int32 InStep = 0;

			for (int32 First = 0; First < Stands.People.Num(); ++First)
			{
				for (int32 Second = First + 1; Second < Stands.People.Num(); ++Second)
				{
					if (Apart(Stands.People[First], Stands.People[Second]) < 0.9 && !Stands.People[First].bIsWorking && !Stands.People[Second].bIsWorking)
					{
						Doubles += Stands.People[First].Body == Stands.People[Second].Body ? 1 : 0;
						InStep += Stands.Tracks[First] == Stands.Tracks[Second] ? 1 : 0;
					}
				}
			}

			TestEqual(TEXT("Pairs of one body within 0.9 m"), Doubles, 0);
			TestEqual(TEXT("Pairs on one track within 0.9 m"), InStep, 0);
		});

		// A real drop finds one arm and two, fists, fingers, claps and phones; a floor in one pose reads as copies.
		It(TEXT("joins in a drop in every way it knows, none of them a quarter of the floor's"), [this]() {
			// Ten beats into the first phrase of an act of drops, and into the last act's.
			for (const double Beat : {10.5, 170.5})
			{
				TMap<EPerihelionCrowdMotion, int32> Playing;

				for (int32 Index = 0; Index < Stands.People.Num(); ++Index)
				{
					const CrowdMotion::FTrackPose Pose = CrowdMotion::PoseAt(CrowdMotion::Character(Stands.Tracks[Index]), BuiltInMusic(), Beat * 60.0 / Score::Tempo, FCrowdState());
					Playing.FindOrAdd(Pose.Layer(ELayer::Arms).Motion) += Pose.Layer(ELayer::Arms).Weight == 1.0 ? 1 : 0;
				}

				for (const EPerihelionCrowdMotion Motion : {EPerihelionCrowdMotion::HandsUp, EPerihelionCrowdMotion::HandsLoose, EPerihelionCrowdMotion::HandUp, EPerihelionCrowdMotion::PointUp, EPerihelionCrowdMotion::FistUp, EPerihelionCrowdMotion::FistsUp,
						 EPerihelionCrowdMotion::Clap, EPerihelionCrowdMotion::ClapHigh, EPerihelionCrowdMotion::PhoneHigh})
				{
					// Fewest clap over the head, which takes room to both sides.
					const double Least = Motion == EPerihelionCrowdMotion::ClapHigh ? 0.02 : 0.03;
					const double Share = static_cast<double>(Playing.FindRef(Motion)) / Stands.People.Num();
					const FString Found = FString::Printf(TEXT("Beat %.1f: %.1f %% play motion %d, %.0f to 25"), Beat, 100.0 * Share, static_cast<int32>(Motion), 100.0 * Least);
					AddInfo(Found);
					TestTrue(Found, Share >= Least && Share <= 0.25);
				}
			}
		});

		It(TEXT("films the quiet acts, before the face and over the heads"), [this]() {
			TMap<EPerihelionCrowdMotion, int32> Playing;

			for (int32 Index = 0; Index < Stands.People.Num(); ++Index)
			{
				const CrowdMotion::FTrackPose Pose = CrowdMotion::PoseAt(CrowdMotion::Character(Stands.Tracks[Index]), BuiltInMusic(), 38.0 * 60.0 / Score::Tempo, FCrowdState());
				Playing.FindOrAdd(Pose.Layer(ELayer::Arms).Motion) += Pose.Layer(ELayer::Arms).Weight == 1.0 ? 1 : 0;
			}

			for (const EPerihelionCrowdMotion Motion : {EPerihelionCrowdMotion::PhoneUp, EPerihelionCrowdMotion::PhoneHigh})
			{
				TestTrue(FString::Printf(TEXT("%d of %d play motion %d, at least 3 %%"), Playing.FindRef(Motion), Stands.People.Num(), static_cast<int32>(Motion)), Playing.FindRef(Motion) >= 0.03 * Stands.People.Num());
			}
		});

		It(TEXT("leaves the lens of the In crowd View 35 cm of air to every side, whatever anybody's arms do"), [this]() {
			if (!Crowd)
			{
				return;
			}

			const CrowdContacts::FBodies Bodies(*Crowd);
			const TUniquePtr<FCrowdPose> Poser = Bodies.Poser();
			const FVector3f Lens(StageSpace::Position(Views::At(EPerihelionView::InCrowd, 0, 0.0, 1.0, 0.0, 0.0).Position));
			double Nearest = UE_DOUBLE_BIG_NUMBER;

			for (int32 Index = 0; Index < Stands.People.Num(); ++Index)
			{
				if (FVector2D::Distance(FVector2D(Stands.People[Index].Position.X, Stands.People[Index].Position.Z), FVector2D(0.0, 27.0)) > 1.8)
				{
					continue;
				}

				for (int32 Moment = 0; Moment < Score::LoopSeconds * 16.0; ++Moment)
				{
					for (const FPosedVolume& Volume : PosedAt(Bodies, *Poser, Stands, *Crowd, Index, Moment / 16.0))
					{
						Nearest = FMath::Min(Nearest, FMath::PointDistToSegment(FVector(Lens), FVector(Volume.Start), FVector(Volume.End)) - FMath::Max(Volume.StartRadius, Volume.EndRadius));
					}
				}
			}

			TestTrue(FString::Printf(TEXT("%.0f cm at the nearest"), Nearest), Nearest >= 35.0);
		});

		It(TEXT("has people along the whole barrier with both hands on its rail"), [this]() {
			if (!Crowd)
			{
				return;
			}

			const CrowdContacts::FBodies Bodies(*Crowd);
			const TUniquePtr<FCrowdPose> Poser = Bodies.Poser();
			const FVector From = StageSpace::Position(FVector(-40.0, PropsLayout::BarricadeRailHeight, PropsLayout::Barricades()[0].Z));
			const FVector To = StageSpace::Position(FVector(40.0, PropsLayout::BarricadeRailHeight, PropsLayout::Barricades()[0].Z));
			// Before the first drop every one of them holds on.
			const double Quiet = 5.0 * 60.0 / Score::Tempo;
			int32 Holding = 0;
			int32 Left = 0;

			for (int32 Index = 0; Index < Stands.People.Num(); ++Index)
			{
				if (!CrowdMotion::Character(Stands.Tracks[Index]).bHoldsRail)
				{
					continue;
				}

				++Holding;
				Left += Stands.People[Index].Position.X < 0.0 ? 1 : 0;
				TStaticArray<double, 2> Hands(InPlace, UE_DOUBLE_BIG_NUMBER);
				const TConstArrayView<FBodyVolume> Volumes = Bodies.Volumes(Stands.People[Index].Body, false);
				const TArray<FPosedVolume> Posed = PosedAt(Bodies, *Poser, Stands, *Crowd, Index, Quiet);

				for (int32 Volume = 0; Volume < Volumes.Num(); ++Volume)
				{
					if (Volumes[Volume].Part == EBodyPart::Hand)
					{
						FVector OnRail;
						FVector OnHand;
						FMath::SegmentDistToSegmentSafe(From, To, FVector(Posed[Volume].Start), FVector(Posed[Volume].End), OnRail, OnHand);
						double& Hand = Hands[Volumes[Volume].Side];
						Hand = FMath::Min(Hand, FVector::Distance(OnRail, OnHand) - 100.0 * PropsLayout::BarricadeRailRadius - FMath::Min(Posed[Volume].StartRadius, Posed[Volume].EndRadius));
					}
				}

				for (const double Hand : Hands)
				{
					TestTrue(FString::Printf(TEXT("Person %d's hand is %.1f cm off the rail"), Index, Hand), Hand > -1.5 && Hand < 1.5);
				}
			}

			TestTrue(FString::Printf(TEXT("%d people hold on, %d of them on the left"), Holding, Left), Holding >= 24 && Left >= Holding / 3 && Left <= 2 * Holding / 3);
		});
	});
}

#endif
