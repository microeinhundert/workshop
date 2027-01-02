#include "Misc/AutomationTest.h"

#include "Algo/AnyOf.h"
#include "Algo/Count.h"
#include "Animation/AnimSequence.h"
#include "Async/ParallelFor.h"
#include "Engine/Engine.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/World.h"
#include "Misc/ScopeLock.h"
#include "Rendering/SkeletalMeshModel.h"

#include "Crowd/BodyVolumes.h"
#include "Crowd/CrowdContacts.h"
#include "Crowd/CrowdLayout.h"
#include "Crowd/CrowdLens.h"
#include "Crowd/CrowdMotion.h"
#include "Crowd/CrowdPose.h"
#include "Crowd/CrowdStanding.h"
#include "Crowd/HallContacts.h"
#include "Crowd/LayeredPose.h"
#include "Performer/PerformerMotion.h"
#include "PerihelionCrowd.h"
#include "PerihelionPerformer.h"
#include "PerihelionStage.h"
#include "Score.h"
#include "StageSpace.h"
#include "Tests/BuiltInMusic.h"
#include "Views.h"

#if WITH_DEV_AUTOMATION_TESTS && WITH_EDITOR

/**
 * Nobody passes through anybody, through themself or through the hall at any moment of
 * the show: the crowd `npm run unreal:generate` saved under `Content/`, every one of its
 * 7,202 people, in the poses the stage draws them in. The spec runs after a generate.
 */
BEGIN_DEFINE_SPEC(FCrowdContactsSpec, "Perihelion.CrowdContacts", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * How deep two people may lie in each other, centimetres: in a press they touch, and cloth gives by about this before
 * the eye sees one body in another; nothing of a hand or a sleeve is as thin.
 */
static constexpr double Touch = 1.5;

/**
 * How deep a body may lie in itself, centimetres: an arm that rests on the ribs or
 * the hip presses a loose top flat, which stands off the body by about 3 cm. The people's meshes differ a little
 * between the systems they are generated on, and a body is measured by its mesh, which makes up to 4 mm more.
 */
static constexpr double Rest = 3.5;

/**
 * The generated crowd.
 */
UPerihelionCrowd* Crowd = nullptr;

/**
 * The performer.
 */
UPerihelionPerformer* Performer = nullptr;

/**
 * A mesh's bones in its own space in the reference pose.
 */
static TArray<FTransform> AtRest(const USkeletalMesh& Mesh)
{
	const FReferenceSkeleton& Skeleton = Mesh.GetRefSkeleton();
	TArray<FTransform> Bones = Skeleton.GetRefBonePose();

	for (int32 Bone = 1; Bone < Bones.Num(); ++Bone)
	{
		Bones[Bone] = Bones[Bone] * Bones[Skeleton.GetParentIndex(Bone)];
	}

	return Bones;
}

/**
 * Everyone where they stand.
 */
TArray<Perihelion::CrowdContacts::FStanding> Everyone(const Perihelion::FStandingCrowd& Floor) const
{
	TArray<Perihelion::CrowdContacts::FStanding> People;

	for (int32 Index = 0; Index < Floor.People.Num(); ++Index)
	{
		const Perihelion::CrowdLayout::FPerson& Person = Floor.People[Index];
		People.Add({.Placement = Perihelion::FStandingCrowd::Placement(Person, *Crowd), .Body = Person.Body, .bHoldsPhone = Person.bHoldsPhone, .Track = Floor.Tracks[Index]});
	}

	return People;
}

/**
 * Everyone who stands near the lens of a View at some moment of the show, whom the
 * stage draws in full and gives a life of their own, and whoever they could touch.
 */
TArray<Perihelion::CrowdContacts::FStanding> NearTheLenses() const
{
	using namespace Perihelion;

	constexpr double Seconds = 0.5;
	constexpr double ArmsReach = 175.0;
	const FStandingCrowd Floor = FStandingCrowd::Of(*Crowd);
	TArray<CrowdContacts::FStanding> People = Everyone(Floor);
	TSet<int32> Near;

	for (int32 Moment = 0; Moment * Seconds < Score::LoopSeconds; ++Moment)
	{
		const int32 Act = FMath::Clamp(static_cast<int32>(Moment * Seconds * Score::Tempo / 60.0) / Score::BeatsPerAct, 0, 5);

		for (int32 View = 0; View < ViewCount; ++View)
		{
			const FViewPose Pose = Views::At(static_cast<EPerihelionView>(View), Act, Moment * Seconds, 1.0, 0.0, 0.0);
			const FTransform Placement = Views::Placement(Pose);
			const FVector Ahead = StageSpace::PlanPosition(Placement.GetLocation() + 100.0 * Placement.GetUnitAxis(EAxis::X)) - StageSpace::PlanPosition(Placement.GetLocation());
			const double Half = FMath::RadiansToDegrees(FMath::Atan(FMath::Tan(FMath::DegreesToRadians(0.5 * Pose.VerticalFieldOfView)) * 16.0 / 9.0 / Pose.Zoom));
			TStaticArray<int32, CrowdLens::MaximumPeople> Selected;
			const int32 Count = CrowdLens::Select({.Position = Pose.Position, .Forward = Ahead.GetSafeNormal(), .HalfFieldOfView = Half}, Floor.People, MakeArrayView(Selected.GetData(), Selected.Num()));
			Near.Append(TConstArrayView<int32>(Selected.GetData(), Count));
		}
	}

	for (const int32 Index : Near)
	{
		const CrowdLayout::FPerson& Person = Floor.People[Index];
		People[Index].Person = Index;
		People[Index].StageYaw = FMath::FindDeltaAngleDegrees(Person.Facing, CrowdLayout::FacingStage(Person.Position.X, Person.Position.Z));
	}

	return People.FilterByPredicate([&](const CrowdContacts::FStanding& Each) {
		return Algo::AnyOf(Near, [&](const int32 Index) {
			return FVector::Dist2D(People[Index].Placement.GetLocation(), Each.Placement.GetLocation()) < ArmsReach;
		});
	});
}

/**
 * The bones of the performer at a time of the show, in their mesh's space.
 */
static void PosePerformer(Perihelion::FLayeredPose& Pose, const FReferenceSkeleton& Skeleton, const double Seconds, TArray<FTransform>& Bones)
{
	using namespace Perihelion;

	const TStaticArray<FPoseLayer, PerformerMotion::LayerCount> Layers = PerformerMotion::PoseAt(BuiltInMusic(), Seconds, FCrowdState());
	Pose.Evaluate(MakeArrayView(Layers.GetData(), Layers.Num()), false, Bones);

	for (int32 Bone = 1; Bone < Bones.Num(); ++Bone)
	{
		Bones[Bone] = Bones[Bone] * Bones[Skeleton.GetParentIndex(Bone)];
	}
}

/**
 * What poses the performer.
 */
TUniquePtr<Perihelion::FLayeredPose> PerformerPoser() const
{
	TArray<Perihelion::FPoseClip> Clips;

	for (const FPerihelionPerformerClip& Move : Performer->Moves)
	{
		Clips.Add({.Sequence = Move.Clip, .LoopBeats = Move.LoopBeats});
	}

	return MakeUnique<Perihelion::FLayeredPose>(MoveTemp(Clips), nullptr, Performer->ArmsMask, *Performer->Mesh);
}

/**
 * How far skin has to come out of the cloth over it to show, centimetres.
 */
static constexpr double Shows = 0.3;

/**
 * A point of a skinned mesh: where it lies at rest, and the bones that hold it.
 */
struct FHeld
{
	/**
	 * Where it lies in the reference pose, centimetres.
	 */
	FVector At = FVector::ZeroVector;

	/**
	 * The bones and how much each holds, 0 to 1.
	 */
	TArray<TPair<int32, float>, TInlineAllocator<8>> By;

	/**
	 * Where a pose takes it.
	 */
	FVector Moved(const TConstArrayView<FTransform> Moves) const
	{
		FVector To = FVector::ZeroVector;

		for (const TPair<int32, float>& Bone : By)
		{
			To += Moves[Bone.Key].TransformPosition(At) * Bone.Value;
		}

		return To;
	}
};

/**
 * A point of the skin that lies under cloth at rest, with the cloth round it.
 */
struct FCovered
{
	/**
	 * The skin's point.
	 */
	int32 Skin = 0;

	/**
	 * The triangles of the cloth near it that it lies behind.
	 */
	TArray<int32> Cloth;

	/**
	 * The one of them right over it.
	 */
	int32 Over = INDEX_NONE;
};

/**
 * A body's skin and the cloth over it.
 */
struct FClothed
{
	/**
	 * The points of the skin.
	 */
	TArray<FHeld> Skin;

	/**
	 * The points of the clothes.
	 */
	TArray<FHeld> Cloth;

	/**
	 * The clothes' triangles.
	 */
	TArray<FIntVector> Triangles;

	/**
	 * The points of the skin that lie under them.
	 */
	TArray<FCovered> Covered;
};

/**
 * How far out of a triangle's face a point lies along the way to the nearest place on it, centimetres: negative behind
 * it, and nothing where the triangle does not lie square between the point and the open, as beside a hem.
 */
static double OutOf(const FVector& At, const FVector& A, const FVector& B, const FVector& C, double& Apart)
{
	const FVector Way = At - FMath::ClosestPointOnTriangleToPoint(At, A, B, C);
	Apart = Way.Size();
	const double Out = FVector::DotProduct(Way, FVector::CrossProduct(C - A, B - A).GetSafeNormal());

	return FMath::Abs(Out) > 0.8 * Apart ? Out : 0.0;
}

/**
 * The points of a mesh drawn in one of its slots, and its triangles.
 */
static void ReadSlot(const USkeletalMesh& Mesh, const FName Slot, TArray<FHeld>& Points, TArray<FIntVector>& Triangles)
{
	const FSkeletalMeshLODModel& Model = Mesh.GetImportedModel()->LODModels[0];

	for (const FSkelMeshSection& Section : Model.Sections)
	{
		if (Mesh.GetMaterials()[Section.MaterialIndex].MaterialSlotName != Slot)
		{
			continue;
		}

		const int32 First = Points.Num() - static_cast<int32>(Section.BaseVertexIndex);

		for (const FSoftSkinVertex& Vertex : Section.SoftVertices)
		{
			FHeld& Point = Points.AddDefaulted_GetRef();
			Point.At = FVector(Vertex.Position);

			for (int32 Influence = 0; Influence < MAX_TOTAL_INFLUENCES; ++Influence)
			{
				if (Vertex.InfluenceWeights[Influence] > 0)
				{
					Point.By.Emplace(Section.BoneMap[Vertex.InfluenceBones[Influence]], static_cast<float>(Vertex.InfluenceWeights[Influence]) / 65535.0f);
				}
			}
		}

		const int32 Start = static_cast<int32>(Section.BaseIndex);

		for (int32 Corner = Start; Corner < Start + 3 * static_cast<int32>(Section.NumTriangles); Corner += 3)
		{
			Triangles.Emplace(First + static_cast<int32>(Model.IndexBuffer[Corner]), First + static_cast<int32>(Model.IndexBuffer[Corner + 1]), First + static_cast<int32>(Model.IndexBuffer[Corner + 2]));
		}
	}
}

/**
 * A body's skin and clothes, and which of the skin lies within a few centimetres under them at rest.
 */
static FClothed Dressed(const USkeletalMesh& Mesh)
{
	constexpr double Cell = 5.0;
	FClothed Body;
	TArray<FIntVector> Unused;
	ReadSlot(Mesh, TEXT("Skin"), Body.Skin, Unused);
	ReadSlot(Mesh, TEXT("Clothes"), Body.Cloth, Body.Triangles);
	TMap<FIntVector, TArray<int32>> Cells;

	/**
	 * The cell of space a point lies in.
	 */
	const auto CellOf = [](const FVector& At) {
		return FIntVector(FMath::FloorToInt32(At.X / Cell), FMath::FloorToInt32(At.Y / Cell), FMath::FloorToInt32(At.Z / Cell));
	};

	/**
	 * A corner of a triangle at rest.
	 */
	const auto Corner = [&Body](const int32 Triangle, const int32 Which) {
		return Body.Cloth[Body.Triangles[Triangle][Which]].At;
	};

	for (int32 Index = 0; Index < Body.Triangles.Num(); ++Index)
	{
		Cells.FindOrAdd(CellOf((Corner(Index, 0) + Corner(Index, 1) + Corner(Index, 2)) / 3.0)).Add(Index);
	}

	// Every third point: the skin's are a few millimetres apart.
	for (int32 Point = 0; Point < Body.Skin.Num(); Point += 3)
	{
		const FVector At = Body.Skin[Point].At;
		FCovered Covered{.Skin = Point};
		double Nearest = Cell;
		double OutOfNearest = 0.0;

		for (int32 Beside = 0; Beside < 27; ++Beside)
		{
			const TArray<int32>* const Near = Cells.Find(CellOf(At) + FIntVector(Beside % 3 - 1, Beside / 3 % 3 - 1, Beside / 9 - 1));

			for (const int32 Triangle : Near ? MakeArrayView(*Near) : TConstArrayView<int32>())
			{
				const FVector A = Corner(Triangle, 0);

				// A hem's turned-in side looks at the skin and hides none of it.
				if (FVector::DotProduct(At - A, FVector::CrossProduct(Corner(Triangle, 2) - A, Corner(Triangle, 1) - A)) >= 0.0)
				{
					continue;
				}

				Covered.Cloth.Add(Triangle);
				double Apart = 0.0;

				if (const double Out = OutOf(At, A, Corner(Triangle, 1), Corner(Triangle, 2), Apart); Apart < Nearest)
				{
					Nearest = Apart;
					OutOfNearest = Out;
					Covered.Over = Triangle;
				}
			}
		}

		if (OutOfNearest < -0.05)
		{
			Body.Covered.Add(MoveTemp(Covered));
		}
	}

	return Body;
}

/**
 * How a pose moves what each bone of a mesh holds, from where it lies at rest.
 */
static TArray<FTransform> MovesOf(const USkeletalMesh& Mesh, const TConstArrayView<FTransform> Bones)
{
	TArray<FTransform> Moves = AtRest(Mesh);

	for (int32 Bone = 0; Bone < Moves.Num(); ++Bone)
	{
		Moves[Bone] = Moves[Bone].Inverse() * Bones[Bone];
	}

	return Moves;
}

/**
 * Every motion of the repertoire at eight moments of its loop, the arms' over a body that bounces.
 */
TArray<TArray<FTransform>> PosesOfEveryMotion(const Perihelion::CrowdContacts::FBodies& Bodies) const
{
	using namespace Perihelion;

	const TUniquePtr<FCrowdPose> Poser = Bodies.Poser();
	TArray<TArray<FTransform>> Poses;

	for (const FPerihelionCrowdMotionClip& Clip : Crowd->Motions)
	{
		for (int32 Moment = 0; Moment < 8; ++Moment)
		{
			const double Beat = Clip.LoopBeats * (Moment / 8.0);
			CrowdMotion::FTrackPose Pose;

			for (CrowdMotion::FLayerPose& Layer : Pose.Layers)
			{
				Layer = {.Motion = EPerihelionCrowdMotion::Bounce, .Beat = Beat, .Weight = 0.0};
			}

			Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::Body)] = {.Motion = Clip.bIsArmsOnly ? EPerihelionCrowdMotion::Bounce : Clip.Motion, .Beat = Beat, .Weight = 1.0};
			Pose.Layers[static_cast<int32>(CrowdAssets::ELayer::Arms)] = {.Motion = Clip.bIsArmsOnly ? Clip.Motion : EPerihelionCrowdMotion::HandsUp, .Beat = Beat, .Weight = Clip.bIsArmsOnly ? 1.0 : 0.0};
			TArray<FTransform>& Bones = Poses.AddDefaulted_GetRef();
			Bones.SetNum(Bodies.BoneCount());
			Bodies.Pose(*Poser, Pose, false, Bones);
		}
	}

	return Poses;
}

/**
 * The words for a part of a body.
 */
static const TCHAR* NameOf(const Perihelion::EBodyPart Part)
{
	constexpr const TCHAR* Names[] = {TEXT("head"), TEXT("trunk"), TEXT("upper arm"), TEXT("forearm"), TEXT("hand"), TEXT("phone"), TEXT("leg"), TEXT("hair")};
	static_assert(UE_ARRAY_COUNT(Names) == Perihelion::BodyPartCount);

	return Names[static_cast<int32>(Part)];
}

/**
 * The words for a group of a body.
 */
static const TCHAR* NameOf(const Perihelion::CrowdContacts::EGroup Group)
{
	constexpr const TCHAR* Names[] = {TEXT("head"), TEXT("trunk"), TEXT("arm"), TEXT("hand"), TEXT("leg"), TEXT("hair")};
	static_assert(UE_ARRAY_COUNT(Names) == Perihelion::CrowdContacts::GroupCount);

	return Names[static_cast<int32>(Group)];
}

END_DEFINE_SPEC(FCrowdContactsSpec)

void FCrowdContactsSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Crowd = LoadObject<UPerihelionCrowd>(nullptr, *FString::Printf(TEXT("%s.%s"), *CrowdAssets::Path(CrowdAssets::Crowd), CrowdAssets::Crowd), nullptr, LOAD_NoWarn | LOAD_Quiet);
		Performer = LoadObject<UPerihelionPerformer>(nullptr, *FString::Printf(TEXT("%s.%s"), *CrowdAssets::Path(PerformerAssets::Performer), PerformerAssets::Performer), nullptr, LOAD_NoWarn | LOAD_Quiet);
		TestTrue(TEXT("The crowd and the performer (run `npm run unreal:generate`)"), Crowd && !Crowd->Bodies.IsEmpty() && Crowd->Motions.Num() == PerihelionCrowdMotionCount && Performer && Performer->Mesh);
	});

	Describe(TEXT("The measure"), [this]() {
		// What the bars miss, the other cases cannot see; what they take in beside the body, they cry over.
		It(TEXT("lies along the skin, the cloth and the hair of every body: nineteen points in twenty within 3 cm, of the hair within 3 more than it gives"), [this]() {
			if (HasAnyErrors())
			{
				return;
			}

			const CrowdContacts::FBodies Bodies(*Crowd);

			for (int32 Body = 0; Body < Crowd->Bodies.Num(); ++Body)
			{
				const USkeletalMesh& Mesh = *Crowd->Bodies[Body].Mesh;
				const TArray<FBodyVolume>& Volumes = Bodies.Volumes(Body, false);
				TArray<FPosedVolume> Posed;
				Posed.SetNum(Volumes.Num());
				BodyVolumes::Pose(Volumes, AtRest(Mesh), FTransform::Identity, Posed);

				for (const bool bIsHair : {false, true})
				{
					const double Within = 3.0 + (bIsHair ? BodyVolumes::HairGives : 0.0);
					int32 Count = 0;
					int32 Near = 0;

					for (const FSkelMeshSection& Section : Mesh.GetImportedModel()->LODModels[0].Sections)
					{
						const FName Slot = Mesh.GetMaterials()[Section.MaterialIndex].MaterialSlotName;

						if (bIsHair ? Slot != TEXT("Hair") && Slot != TEXT("Locks") : Slot != TEXT("Skin") && Slot != TEXT("Clothes"))
						{
							continue;
						}

						for (const FSoftSkinVertex& Vertex : Section.SoftVertices)
						{
							double Out = UE_DOUBLE_BIG_NUMBER;

							for (int32 Index = 0; Index < Posed.Num(); ++Index)
							{
								// The flesh is held to its own bars, which the hair's would hide a gap in.
								if (bIsHair || Volumes[Index].Part != EBodyPart::Hair)
								{
									Out = FMath::Min(Out, BodyVolumes::Distance(Posed[Index], FVector3f(Vertex.Position)));
								}
							}

							++Count;
							Near += Out < Within ? 1 : 0;
						}
					}

					TestTrue(FString::Printf(TEXT("%s: %.1f%% of the points of its %s within %.0f cm, over 95%%"), *Mesh.GetName(), 100.0 * Near / FMath::Max(1, Count), bIsHair ? TEXT("hair") : TEXT("body"), Within), Near >= 0.95 * Count);
				}
			}
		});

		It(TEXT("looks often enough: from one of its moments to the next no hand goes farther than it is thick"), [this]() {
			if (HasAnyErrors())
			{
				return;
			}

			const CrowdContacts::FBodies Bodies(*Crowd);
			const TUniquePtr<FCrowdPose> Poser = Bodies.Poser();
			TArray<FTransform> Before;
			TArray<FTransform> Now;
			double Farthest = 0.0;
			const int32 Hands[] = {Crowd->Bodies[0].Mesh->GetRefSkeleton().FindBoneIndex(TEXT("hand_l")), Crowd->Bodies[0].Mesh->GetRefSkeleton().FindBoneIndex(TEXT("hand_r"))};

			// The bars of the fastest act: the last drops.
			for (int32 Moment = 0; Moment < 15 * CrowdContacts::MomentsPerSecond; ++Moment)
			{
				Swap(Before, Now);
				Bodies.PosesAt(*Poser, BuiltInMusic(), 74.0 + static_cast<double>(Moment) / CrowdContacts::MomentsPerSecond, Now);

				for (int32 Track = 0; Moment > 0 && Track < CrowdMotion::TrackCount; ++Track)
				{
					for (const int32 Hand : Hands)
					{
						Farthest = FMath::Max(Farthest, FVector::Distance(Before[Track * Bodies.BoneCount() + Hand].GetLocation(), Now[Track * Bodies.BoneCount() + Hand].GetLocation()));
					}
				}
			}

			// A palm is 4 cm thick, and what it goes through at least as much.
			TestTrue(FString::Printf(TEXT("The fastest hand goes %.1f cm from one moment to the next, under 4.5"), Farthest), Farthest < 4.5);
		});
	});

	Describe(TEXT("Nobody"), [this]() {
		It(TEXT("passes through anybody else, at any of the show's 11,520 moments"), [this]() {
			if (HasAnyErrors())
			{
				return;
			}

			const CrowdContacts::FBodies Bodies(*Crowd);
			const TArray<CrowdContacts::FMeeting> Meetings = CrowdContacts::Find(Bodies, Everyone(FStandingCrowd::Of(*Crowd)), {.Allowed = Touch});
			TestEqual(TEXT("Parts of one person in another's"), Meetings.Num(), 0);

			for (const CrowdContacts::FMeeting& Meeting : MakeArrayView(Meetings).Left(12))
			{
				AddError(FString::Printf(TEXT("Person %d's %s is %.1f cm in person %d's %s at %.2f s, at %s"), Meeting.First, NameOf(Meeting.FirstGroup), Meeting.Depth, Meeting.Second, NameOf(Meeting.SecondGroup), Meeting.Seconds,
					*StageSpace::PlanPosition(FVector(Meeting.Where)).ToCompactString()));
			}
		});

		// The desk may hold the crowd's energy anywhere; everyone's room is worked out for all of it.
		It(TEXT("passes through anybody else while the desk holds the crowd's energy"), [this]() {
			if (HasAnyErrors())
			{
				return;
			}

			const CrowdContacts::FBodies Bodies(*Crowd);
			const TArray<CrowdContacts::FStanding> People = Everyone(FStandingCrowd::Of(*Crowd));
			const double Phrase = Score::BeatsPerPhrase * 60.0 / Score::Tempo;

			for (const double Energy : {0.2, 0.5, 0.65, 0.8, 1.0})
			{
				const TArray<CrowdContacts::FMeeting> Meetings = CrowdContacts::Find(Bodies, People, {.Allowed = Touch, .MomentsPerSecond = 32, .From = Phrase, .Until = 2.0 * Phrase, .Desk = {.bIsEnergyHeld = true, .Energy = Energy}});
				TestEqual(FString::Printf(TEXT("Parts of one person in another's at an energy of %.2f (the deepest %.1f cm)"), Energy, Meetings.IsEmpty() ? 0.0f : Meetings[0].Depth), Meetings.Num(), 0);
			}
		});

		It(TEXT("passes through themself, on any track and any body"), [this]() {
			if (HasAnyErrors())
			{
				return;
			}

			const CrowdContacts::FBodies Bodies(*Crowd);
			const TArray<CrowdContacts::FSelfMeeting> Meetings = CrowdContacts::FindWithin(Bodies, Crowd->Bodies.Num(), Rest);
			TestEqual(TEXT("Bodies on tracks that go into themselves"), Meetings.Num(), 0);

			for (const CrowdContacts::FSelfMeeting& Meeting : MakeArrayView(Meetings).Left(12))
			{
				AddError(FString::Printf(TEXT("%s on track %d has %.1f cm of a %s in its %s at %.2f s"), *Crowd->Bodies[Meeting.Body].Mesh->GetName(), Meeting.Track, Meeting.Depth, NameOf(Meeting.First), NameOf(Meeting.Second), Meeting.Seconds));
			}
		});

		// Whoever stands near a lens is drawn with more than their track's motion.
		It(TEXT("passes through anybody else or themself as they look about, breathe and lean near a lens"), [this]() {
			if (HasAnyErrors())
			{
				return;
			}

			const CrowdContacts::FBodies Bodies(*Crowd);
			const TArray<CrowdContacts::FStanding> People = NearTheLenses();
			const int32 Alive = static_cast<int32>(Algo::CountIf(People, [](const CrowdContacts::FStanding& Person) {
				return Person.Person != INDEX_NONE;
			}));
			TestTrue(FString::Printf(TEXT("%d people near a lens, over 60"), Alive), Alive > 60);
			const TArray<CrowdContacts::FMeeting> Meetings = CrowdContacts::Find(Bodies, People, {.Allowed = Touch, .MomentsPerSecond = 32});
			TestEqual(TEXT("Parts of one person in another's"), Meetings.Num(), 0);

			for (const CrowdContacts::FMeeting& Meeting : MakeArrayView(Meetings).Left(12))
			{
				AddError(FString::Printf(TEXT("Person %d's %s is %.1f cm in person %d's %s at %.2f s, at %s"), People[Meeting.First].Person, NameOf(Meeting.FirstGroup), Meeting.Depth, People[Meeting.Second].Person, NameOf(Meeting.SecondGroup), Meeting.Seconds,
					*StageSpace::PlanPosition(FVector(Meeting.Where)).ToCompactString()));
			}

			TArray<CrowdContacts::FSelfMeeting> Deepest;
			Deepest.SetNum(People.Num());

			ParallelFor(People.Num(), [&](const int32 Index) {
				const CrowdContacts::FStanding& Person = People[Index];

				if (Person.Person == INDEX_NONE)
				{
					return;
				}

				const TArray<FBodyVolume>& Volumes = Bodies.Volumes(Person.Body, Person.bHoldsPhone);
				const TUniquePtr<FCrowdPose> Poser = Bodies.Poser();
				TArray<FTransform> Bones;
				TArray<FPosedVolume> Posed;
				Bones.SetNum(Bodies.BoneCount());
				Posed.SetNum(Volumes.Num());

				for (int32 Moment = 0; Moment < Score::LoopSeconds * 32.0; ++Moment)
				{
					Bodies.PoseAlive(*Poser, Person, BuiltInMusic(), Moment / 32.0, FCrowdState(), Bones);
					BodyVolumes::Pose(Volumes, Bones, FTransform::Identity, Posed);

					if (CrowdContacts::FSelfMeeting Here = CrowdContacts::Within(Volumes, Posed); Here.Depth > Deepest[Index].Depth)
					{
						Here.Seconds = static_cast<float>(Moment) / 32.0f;
						Deepest[Index] = Here;
					}
				}
			});

			for (int32 Index = 0; Index < People.Num(); ++Index)
			{
				const CrowdContacts::FSelfMeeting& Here = Deepest[Index];
				TestTrue(FString::Printf(TEXT("Person %d, body %d on track %d, has %.1f cm of a %s in their %s at %.2f s, at most %.1f"), People[Index].Person, People[Index].Body, People[Index].Track, Here.Depth, NameOf(Here.First), NameOf(Here.Second),
							 Here.Seconds, Rest),
					Here.Depth <= Rest);
			}
		});

		It(TEXT("has skin that comes through their top as they raise their arms, clap or jump"), [this]() {
			if (HasAnyErrors())
			{
				return;
			}

			const CrowdContacts::FBodies Bodies(*Crowd);
			const TArray<TArray<FTransform>> Poses = PosesOfEveryMotion(Bodies);

			for (const FPerihelionCrowdBody& Body : Crowd->Bodies)
			{
				const FClothed Dress = Dressed(*Body.ActorMesh);
				TArray<double> Outside;
				Outside.SetNumZeroed(Poses.Num());
				TArray<int32> Through;
				Through.SetNumZeroed(Poses.Num());
				TArray<FVector> Where;
				Where.SetNumZeroed(Poses.Num());

				ParallelFor(Poses.Num(), [&](const int32 Pose) {
					const TArray<FTransform> Moves = MovesOf(*Body.ActorMesh, Poses[Pose]);
					TArray<FVector> Cloth;

					for (const FHeld& Point : Dress.Cloth)
					{
						Cloth.Add(Point.Moved(Moves));
					}

					for (const FCovered& Each : Dress.Covered)
					{
						const FVector At = Dress.Skin[Each.Skin].Moved(Moves);
						double Nearest = UE_DOUBLE_BIG_NUMBER;
						double Out = 0.0;

						for (const int32 Triangle : Each.Cloth)
						{
							const FIntVector& Corners = Dress.Triangles[Triangle];
							double Apart = 0.0;

							if (const double Here = OutOf(At, Cloth[Corners.X], Cloth[Corners.Y], Cloth[Corners.Z], Apart); Apart < Nearest)
							{
								Nearest = Apart;
								Out = Here;
							}
						}

						// Between two folds the nearest cloth may be the one of the other:
						// the skin shows where it has come out of what lay over it too.
						const FIntVector& Over = Dress.Triangles[Each.Over];
						Out = FMath::Min(Out, FVector::DotProduct(At - Cloth[Over.X], FVector::CrossProduct(Cloth[Over.Z] - Cloth[Over.X], Cloth[Over.Y] - Cloth[Over.X]).GetSafeNormal()));
						Through[Pose] += Out > Shows ? 1 : 0;
						Where[Pose] = Out > Outside[Pose] ? Dress.Skin[Each.Skin].At : Where[Pose];
						Outside[Pose] = FMath::Max(Outside[Pose], Out);
					}
				});

				int32 Worst = 0;
				const double Farthest = FMath::Max(Outside, &Worst);
				TestTrue(TEXT("Skin that lies under cloth"), Dress.Covered.Num() > 20);
				TestTrue(FString::Printf(TEXT("%s: %d of %d covered points come through at once, the farthest %.2f cm (pose %d, at %s at rest), under %.1f"), *Body.ActorMesh->GetName(), Through[Worst], Dress.Covered.Num(), Farthest, Worst,
							 *Where[Worst].ToCompactString(), Shows),
					Farthest <= Shows);
			}
		});

		It(TEXT("has fingers that go through the phone they hold"), [this]() {
			if (HasAnyErrors())
			{
				return;
			}

			const CrowdContacts::FBodies Bodies(*Crowd);
			const TArray<TArray<FTransform>> Poses = PosesOfEveryMotion(Bodies);

			for (const FPerihelionCrowdBody& Body : Crowd->Bodies)
			{
				for (const USkeletalMesh* const Mesh : {Body.PhoneMesh.Get(), Body.ActorPhoneMesh.Get()})
				{
					const FReferenceSkeleton& Skeleton = Mesh->GetRefSkeleton();
					const TArray<FTransform> Rest = AtRest(*Mesh);
					const int32 Hand = Skeleton.FindBoneIndex(TEXT("hand_r"));

					/**
					 * Where a finger of the hand begins.
					 */
					const auto Knuckle = [&](const TCHAR* const Name) {
						return Rest[Skeleton.FindBoneIndex(Name)].GetLocation();
					};
					const FTransform Phone = CrowdAssets::PhoneInHand(Rest[Hand].GetLocation(), Knuckle(TEXT("middle_01_r")), Knuckle(TEXT("index_01_r")), Knuckle(TEXT("pinky_01_r")));
					TArray<FHeld> Skin;
					TArray<FIntVector> Unused;
					ReadSlot(*Mesh, TEXT("Skin"), Skin, Unused);
					Skin.RemoveAll([&](const FHeld& Point) {
						return !Point.By.ContainsByPredicate([&](const TPair<int32, float>& By) {
							return By.Key == Hand || Skeleton.BoneIsChildOf(By.Key, Hand);
						});
					});
					TestTrue(TEXT("The skin of a hand"), Skin.Num() > 50);
					TArray<double> Deepest;
					Deepest.SetNumZeroed(Poses.Num());

					ParallelFor(Poses.Num(), [&](const int32 Pose) {
						const TArray<FTransform> Moves = MovesOf(*Mesh, Poses[Pose]);
						const FTransform Held = Phone * Moves[Hand];

						for (const FHeld& Point : Skin)
						{
							const FVector Within = 0.5 * CrowdAssets::PhoneSize - Held.InverseTransformPosition(Point.Moved(Moves)).GetAbs();
							Deepest[Pose] = FMath::Max(Deepest[Pose], Within.GetMin());
						}
					});

					int32 Worst = 0;
					const double Depth = FMath::Max(Deepest, &Worst);
					TestTrue(FString::Printf(TEXT("%s: a finger is %.2f cm in the phone (pose %d), at most 0.1"), *Mesh->GetName(), Depth, Worst), Depth <= 0.1);
				}
			}
		});

		It(TEXT("is the performer, who keeps their arms out of themself"), [this]() {
			if (HasAnyErrors())
			{
				return;
			}

			const TArray<FBodyVolume> Volumes = BodyVolumes::Of(*Performer->Mesh);
			const TUniquePtr<FLayeredPose> Poser = PerformerPoser();
			TArray<FTransform> Bones;
			TArray<FPosedVolume> Posed;
			Bones.SetNum(Poser->BoneCount());
			Posed.SetNum(Volumes.Num());
			CrowdContacts::FSelfMeeting Deepest;

			for (int32 Moment = 0; Moment < Score::LoopSeconds * CrowdContacts::MomentsPerSecond; ++Moment)
			{
				PosePerformer(*Poser, Performer->Mesh->GetRefSkeleton(), static_cast<double>(Moment) / CrowdContacts::MomentsPerSecond, Bones);
				BodyVolumes::Pose(Volumes, Bones, FTransform::Identity, Posed);

				if (CrowdContacts::FSelfMeeting Here = CrowdContacts::Within(Volumes, Posed); Here.Depth > Deepest.Depth)
				{
					Here.Seconds = static_cast<float>(Moment) / CrowdContacts::MomentsPerSecond;
					Deepest = Here;
				}
			}

			TestTrue(FString::Printf(TEXT("%.1f cm of a %s in the %s at %.2f s, at most %.1f"), Deepest.Depth, NameOf(Deepest.First), NameOf(Deepest.Second), Deepest.Seconds, Rest), Deepest.Depth <= Rest);
		});
	});

	Describe(TEXT("The hall"), [this]() {
		It(TEXT("is passed through by nobody: no barrier, desk, booth or truss, the crew at their desks and the performer at the decks among them"), [this]() {
			if (HasAnyErrors())
			{
				return;
			}

			UWorld* const World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("CrowdContactsSpec"));
			GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
			APerihelionStage* const Stage = World->SpawnActor<APerihelionStage>();
			Stage->Tick(1.0f / 60.0f);
			const HallContacts::FHall Hall(*Stage, FBox(FVector(-32.0, 0.0, 5.6), FVector(32.0, 2.4, 71.5)));

			const CrowdContacts::FBodies Bodies(*Crowd);
			TArray<CrowdContacts::FStanding> Beside;
			TArray<HallContacts::FNearby> Faces;
			const TArray<CrowdContacts::FStanding> People = Everyone(FStandingCrowd::Of(*Crowd));
			TArray<HallContacts::FNearby> Nearby;
			Nearby.SetNum(People.Num());
			ParallelFor(People.Num(), [&](const int32 Index) {
				Nearby[Index] = Hall.Near(People[Index].Placement.GetLocation(), 75.0);
			});

			for (int32 Index = 0; Index < People.Num(); ++Index)
			{
				if (!Nearby[Index].Faces.IsEmpty())
				{
					Beside.Add(People[Index]);
					Faces.Add(MoveTemp(Nearby[Index]));
				}
			}

			TArray<HallContacts::FMeeting> Deepest;
			TArray<double> Whens;
			Deepest.SetNum(Beside.Num());
			Whens.SetNumZeroed(Beside.Num());

			// Everyone on a track is in the same pose at a moment, so it is made once for all of them.
			TArray<TArray<int32>> OnTrack;
			OnTrack.SetNum(CrowdMotion::TrackCount);

			for (int32 Index = 0; Index < Beside.Num(); ++Index)
			{
				OnTrack[Beside[Index].Track].Add(Index);
			}

			// A few tracks hold most of those who stand beside something, so
			// each track's show is looked through in several stretches at once.
			constexpr int32 Stretches = 16;
			constexpr int32 Moments = static_cast<int32>(Score::LoopSeconds * CrowdContacts::MomentsPerSecond);
			FCriticalSection Lock;

			ParallelFor(OnTrack.Num() * Stretches, [&](const int32 Piece) {
				const int32 Track = Piece / Stretches;
				const int32 Stretch = Piece % Stretches;

				if (OnTrack[Track].IsEmpty())
				{
					return;
				}

				const CrowdMotion::FTrackCharacter& Character = CrowdMotion::Character(Track);
				const TUniquePtr<FCrowdPose> Poser = Bodies.Poser();
				TArray<FTransform> Bones;
				TArray<FPosedVolume> Posed;
				TMap<int32, TPair<HallContacts::FMeeting, double>> Met;
				Bones.SetNum(Bodies.BoneCount());

				for (int32 Moment = Stretch * Moments / Stretches; Moment < (Stretch + 1) * Moments / Stretches; ++Moment)
				{
					const double Seconds = static_cast<double>(Moment) / CrowdContacts::MomentsPerSecond;
					Bodies.Pose(*Poser, CrowdMotion::PoseAt(Character, BuiltInMusic(), Seconds, FCrowdState()), Character.bIsMirrored, Bones);

					for (const int32 Index : OnTrack[Track])
					{
						const CrowdContacts::FStanding& Person = Beside[Index];
						const TArray<FBodyVolume>& Volumes = Bodies.Volumes(Person.Body, Person.bHoldsPhone);
						Posed.SetNum(Volumes.Num(), EAllowShrinking::No);
						BodyVolumes::Pose(Volumes, Bones, Person.Placement, Posed);

						if (const HallContacts::FMeeting Here = Hall.Deepest(Posed, Faces[Index]); Here.Depth > 0.0f && Here.Depth > Met.FindOrAdd(Index).Key.Depth)
						{
							Met[Index] = {Here, Seconds};
						}
					}
				}

				const FScopeLock Locked(&Lock);

				for (const TPair<int32, TPair<HallContacts::FMeeting, double>>& Each : Met)
				{
					if (Each.Value.Key.Depth > Deepest[Each.Key].Depth)
					{
						Deepest[Each.Key] = Each.Value.Key;
						Whens[Each.Key] = Each.Value.Value;
					}
				}
			});

			int32 Passing = 0;

			for (int32 Index = 0; Index < Beside.Num(); ++Index)
			{
				const HallContacts::FMeeting& Meeting = Deepest[Index];

				if (Meeting.Depth > Touch && ++Passing <= 24)
				{
					AddError(FString::Printf(TEXT("%.1f cm of a %s in %s at %.2f s, at %s"), Meeting.Depth, NameOf(Bodies.Volumes(Beside[Index].Body, Beside[Index].bHoldsPhone)[Meeting.Volume].Part), *Meeting.Piece, Whens[Index],
						*StageSpace::PlanPosition(FVector(Meeting.Where)).ToCompactString()));
				}
			}

			TestEqual(TEXT("People who pass through something"), Passing, 0);

			// The performer, whose hands are meant to touch what they play.
			const TArray<FBodyVolume> Volumes = BodyVolumes::Of(*Performer->Mesh);
			const TUniquePtr<FLayeredPose> Poser = PerformerPoser();
			TArray<FTransform> Bones;
			TArray<FPosedVolume> Posed;
			Bones.SetNum(Poser->BoneCount());
			Posed.SetNum(Volumes.Num());
			const HallContacts::FHall Booth(*Stage, FBox(FVector(-2.0, 2.0, -4.3), FVector(2.0, 4.6, -2.0)));
			const HallContacts::FNearby AtBooth = Booth.Near(PerformerLayout::Root().GetLocation(), 110.0);
			HallContacts::FMeeting AtDecks;
			double When = 0.0;

			for (int32 Moment = 0; Moment < Score::LoopSeconds * CrowdContacts::MomentsPerSecond; ++Moment)
			{
				const double Seconds = static_cast<double>(Moment) / CrowdContacts::MomentsPerSecond;
				PosePerformer(*Poser, Performer->Mesh->GetRefSkeleton(), Seconds, Bones);
				BodyVolumes::Pose(Volumes, Bones, PerformerLayout::Root(), Posed);

				if (const HallContacts::FMeeting Here = Booth.Deepest(Posed, AtBooth); Here.Depth > AtDecks.Depth)
				{
					AtDecks = Here;
					When = Seconds;
				}
			}

			TestTrue(FString::Printf(
						 TEXT("The performer's %s goes %.1f cm into %s at %.2f s, at %s, at most %.1f"), NameOf(Volumes[AtDecks.Volume].Part), AtDecks.Depth, *AtDecks.Piece, When, *StageSpace::PlanPosition(FVector(AtDecks.Where)).ToCompactString(), Touch),
				AtDecks.Depth <= Touch);

			GEngine->DestroyWorldContext(World);
			World->DestroyWorld(false);
		});
	});
}

#endif
