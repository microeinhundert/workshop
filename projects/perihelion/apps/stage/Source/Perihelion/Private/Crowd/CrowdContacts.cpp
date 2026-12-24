#include "Crowd/CrowdContacts.h"

#if WITH_EDITOR

#include "Animation/AnimSequence.h"
#include "Async/ParallelFor.h"
#include "Engine/SkeletalMesh.h"
#include "Misc/ScopeLock.h"

#include "Crowd/CrowdMotion.h"
#include "Crowd/CrowdPose.h"
#include "PerihelionCrowd.h"
#include "Score.h"
#include "StageSpace.h"
#include "Views.h"

namespace Perihelion::CrowdContacts
{
	namespace
	{
		/**
		 * The bars of a person asked together, since they lie together: the head, the trunk, either arm, the legs.
		 */
		constexpr int32 BundleCount = 5;

		/**
		 * The bundle a bar belongs to.
		 */
		int32 BundleOf(const FBodyVolume& Volume)
		{
			switch (Volume.Part)
			{
				case EBodyPart::Head:
				case EBodyPart::Hair:
					return 0;
				case EBodyPart::Trunk:
					return 1;
				case EBodyPart::Leg:
					return 4;
				default:
					return 2 + FMath::Max(0, Volume.Side);
			}
		}

		/**
		 * A box round a bundle of bars.
		 */
		struct FBounds
		{
			/**
			 * Its least corner.
			 */
			FVector3f Min = FVector3f(UE_MAX_FLT);

			/**
			 * Its greatest.
			 */
			FVector3f Max = FVector3f(-UE_MAX_FLT);

			/**
			 * Takes a bar in.
			 */
			void Add(const FPosedVolume& Volume)
			{
				const FVector3f Start(Volume.StartRadius);
				const FVector3f End(Volume.EndRadius);
				Min = FVector3f::Min3(Min, Volume.Start - Start, Volume.End - End);
				Max = FVector3f::Max3(Max, Volume.Start + Start, Volume.End + End);
			}

			/**
			 * Whether two boxes meet.
			 */
			bool Meets(const FBounds& Other) const
			{
				return Min.X < Other.Max.X && Other.Min.X < Max.X && Min.Y < Other.Max.Y && Other.Min.Y < Max.Y && Min.Z < Other.Max.Z && Other.Min.Z < Max.Z;
			}
		};

		/**
		 * How far apart two people can stand and still touch with an arm each, centimetres.
		 */
		constexpr double Reach = 175.0;

		/**
		 * The pairs of people who could touch.
		 */
		TArray<FIntPoint> PairsOf(const TConstArrayView<FStanding> People)
		{
			TMap<FIntPoint, TArray<int32>> Cells;
			TArray<FIntPoint> Pairs;

			for (int32 Index = 0; Index < People.Num(); ++Index)
			{
				const FVector At = People[Index].Placement.GetLocation();
				const FIntPoint Cell(FMath::FloorToInt32(At.X / Reach), FMath::FloorToInt32(At.Y / Reach));

				for (int32 Beside = 0; Beside < 9; ++Beside)
				{
					if (const TArray<int32>* const Others = Cells.Find(Cell + FIntPoint(Beside % 3 - 1, Beside / 3 - 1)))
					{
						for (const int32 Other : *Others)
						{
							if (FVector::Dist2D(At, People[Other].Placement.GetLocation()) < Reach)
							{
								Pairs.Emplace(Other, Index);
							}
						}
					}
				}

				Cells.FindOrAdd(Cell).Add(Index);
			}

			return Pairs;
		}

		/**
		 * Whether two bars of one body are ever apart, so that one going into the other is a body passing through
		 * itself: a forearm, a hand or a phone against all but its own arm, and an upper arm against the head.
		 */
		bool CanMeet(const FBodyVolume& First, const FBodyVolume& Second)
		{
			const bool bOneReaches = First.Part == EBodyPart::Forearm || First.Part == EBodyPart::Hand || First.Part == EBodyPart::Phone;
			const bool bOtherReaches = Second.Part == EBodyPart::Forearm || Second.Part == EBodyPart::Hand || Second.Part == EBodyPart::Phone;
			const bool bAreOneArm = First.Side == Second.Side && First.Side != INDEX_NONE && First.Part != EBodyPart::Leg && Second.Part != EBodyPart::Leg;

			return (bOneReaches || bOtherReaches) && !bAreOneArm;
		}

		/**
		 * The least a depth has to show on a 1080p picture for the eye to tell, pixels.
		 */
		constexpr double LeastPixels = 2.0;

		/**
		 * A View's camera at a moment.
		 */
		struct FEye
		{
			/**
			 * Where it stands, centimetres of Unreal's world.
			 */
			FVector At = FVector::ZeroVector;

			/**
			 * Its axes: ahead, to its right, up.
			 */
			FVector Axes[3];

			/**
			 * The tangents of half its picture's width and height.
			 */
			FVector2D Half = FVector2D::ZeroVector;
		};

		/**
		 * The Views' cameras at a moment.
		 */
		TArray<FEye> EyesAt(const double Seconds)
		{
			TArray<FEye> Eyes;
			const int32 Act = FMath::Clamp(static_cast<int32>(Seconds * Score::Tempo / 60.0) / Score::BeatsPerAct, 0, 5);

			for (int32 View = 0; View < ViewCount; ++View)
			{
				const FViewPose Pose = Views::At(static_cast<EPerihelionView>(View), Act, Seconds, 1.0, 0.0, 0.0);
				const FTransform Placement = Views::Placement(Pose);
				const double Up = FMath::Tan(FMath::DegreesToRadians(0.5 * Pose.VerticalFieldOfView)) / Pose.Zoom;
				Eyes.Add({.At = Placement.GetLocation(), .Axes = {Placement.GetUnitAxis(EAxis::X), Placement.GetUnitAxis(EAxis::Y), Placement.GetUnitAxis(EAxis::Z)}, .Half = FVector2D(Up * 16.0 / 9.0, Up)});
			}

			return Eyes;
		}

		/**
		 * Which of the Views see a depth at a point large enough to tell, a bit each. Who stands in the way is not
		 * asked.
		 */
		uint32 SeenBy(const TConstArrayView<FEye> Eyes, const FVector3f& Where, const double Depth)
		{
			uint32 Seen = 0;

			for (int32 View = 0; View < Eyes.Num(); ++View)
			{
				const FEye& Eye = Eyes[View];
				const FVector Toward = FVector(Where) - Eye.At;
				const double Ahead = Toward.Dot(Eye.Axes[0]);

				if (Ahead > 5.0 && FMath::Abs(Toward.Dot(Eye.Axes[1])) < Ahead * Eye.Half.X && FMath::Abs(Toward.Dot(Eye.Axes[2])) < Ahead * Eye.Half.Y && 540.0 * Depth / (Ahead * Eye.Half.Y) >= LeastPixels)
				{
					Seen |= 1U << View;
				}
			}

			return Seen;
		}

		/**
		 * The deepest meetings of one pair, by the groups that met.
		 */
		using FPairMeetings = TStaticArray<FMeeting, GroupCount * GroupCount>;

		/**
		 * One person posed: the bars, and a box round each bundle and round all.
		 */
		struct FPosed
		{
			/**
			 * The box round each bundle.
			 */
			FBounds Bundles[BundleCount];

			/**
			 * The box round all.
			 */
			FBounds All;
		};
	}

	EGroup GroupOf(const EBodyPart Part)
	{
		switch (Part)
		{
			case EBodyPart::Head:
				return EGroup::Head;
			case EBodyPart::Trunk:
				return EGroup::Trunk;
			case EBodyPart::UpperArm:
			case EBodyPart::Forearm:
				return EGroup::Arm;
			case EBodyPart::Hand:
			case EBodyPart::Phone:
				return EGroup::Hand;
			case EBodyPart::Leg:
				return EGroup::Leg;
			case EBodyPart::Hair:
				return EGroup::Hair;
		}

		return EGroup::Trunk;
	}

	FBodies::FBodies(const UPerihelionCrowd& InCrowd) : Crowd(InCrowd), Life(InCrowd.Bodies[0].Mesh->GetRefSkeleton())
	{
		for (const FPerihelionCrowdBody& Body : Crowd.Bodies)
		{
			for (const USkeletalMesh* const Mesh : {Body.Mesh.Get(), Body.PhoneMesh.Get()})
			{
				check(Mesh);
				Most = FMath::Max(Most, ByMesh.Add_GetRef(BodyVolumes::Of(*Mesh, Mesh == Body.PhoneMesh)).Num());
			}
		}

		const FReferenceSkeleton& Skeleton = Crowd.Bodies[0].Mesh->GetRefSkeleton();

		for (int32 Bone = 0; Bone < Skeleton.GetNum(); ++Bone)
		{
			Parents.Add(Skeleton.GetParentIndex(Bone));
		}
	}

	TUniquePtr<FCrowdPose> FBodies::Poser() const
	{
		// The cast stands on one skeleton, so one mesh poses the tracks for all.
		return MakeUnique<FCrowdPose>(Crowd, *Crowd.Bodies[0].Mesh);
	}

	void FBodies::Pose(FCrowdPose& Poser, const CrowdMotion::FTrackPose& Pose, const bool bIsMirrored, const TArrayView<FTransform> Bones) const
	{
		Poser.Evaluate(Pose, bIsMirrored, Bones);
		ToMesh(Bones);
	}

	void FBodies::PoseAlive(FCrowdPose& Poser, const FStanding& Person, const double ShowSeconds, const FCrowdState& Desk, const TArrayView<FTransform> Bones) const
	{
		const CrowdMotion::FTrackCharacter& Character = CrowdMotion::Character(Person.Track);
		const CrowdMotion::FTrackPose Pose = CrowdMotion::PoseAt(Character, ShowSeconds, Desk);
		Poser.Evaluate(Pose, Character.bIsMirrored, Bones);
		Life.Apply(PersonLife::At(Person.Person, ShowSeconds, Person.StageYaw, CrowdMotion::Excitement(Pose)), Bones);
		ToMesh(Bones);
	}

	void FBodies::ToMesh(const TArrayView<FTransform> Bones) const
	{
		for (int32 Bone = 1; Bone < Bones.Num(); ++Bone)
		{
			Bones[Bone] = Bones[Bone] * Bones[Parents[Bone]];
		}
	}

	void FBodies::PosesAt(FCrowdPose& Poser, const double ShowSeconds, TArray<FTransform>& Poses, const FCrowdState& Desk) const
	{
		Poses.SetNumUninitialized(CrowdMotion::TrackCount * Parents.Num());

		for (int32 Track = 0; Track < CrowdMotion::TrackCount; ++Track)
		{
			const CrowdMotion::FTrackCharacter& Character = CrowdMotion::Character(Track);
			Pose(Poser, CrowdMotion::PoseAt(Character, ShowSeconds, Desk), Character.bIsMirrored, TArrayView<FTransform>(&Poses[Track * Parents.Num()], Parents.Num()));
		}
	}

	TArray<FMeeting> Find(const FBodies& Bodies, const TConstArrayView<FStanding> People, const FQuestion& Question)
	{
		const TArray<FIntPoint> Pairs = PairsOf(People);
		const int32 Moments = FMath::RoundToInt32((Question.Until - Question.From) * Question.MomentsPerSecond);
		constexpr int32 Batch = 32;
		TMap<FIntPoint, FPairMeetings> Found;
		FCriticalSection Lock;

		ParallelFor(FMath::DivideAndRoundUp(Moments, Batch), [&](const int32 Part) {
			TMap<FIntPoint, FPairMeetings> Mine;
			TArray<FPosedVolume> Posed;
			TArray<FPosed> Boxes;
			TArray<FTransform> Poses;
			TArray<FTransform> Alive;
			Alive.SetNum(Bodies.BoneCount());
			const TUniquePtr<FCrowdPose> Poser = Bodies.Poser();
			const int32 Stride = Bodies.MostVolumes();
			Posed.SetNumUninitialized(People.Num() * Stride);
			Boxes.SetNum(People.Num());

			for (int32 Moment = Part * Batch; Moment < FMath::Min((Part + 1) * Batch, Moments); ++Moment)
			{
				const double Seconds = Question.From + static_cast<double>(Moment) / Question.MomentsPerSecond;
				Bodies.PosesAt(*Poser, Seconds, Poses, Question.Desk);
				const TArray<FEye> Eyes = EyesAt(Seconds);

				for (int32 Index = 0; Index < People.Num(); ++Index)
				{
					const FStanding& Person = People[Index];
					const TArray<FBodyVolume>& Volumes = Bodies.Volumes(Person.Body, Person.bHoldsPhone);
					const TArrayView<FPosedVolume> Into(&Posed[Index * Stride], Volumes.Num());
					TConstArrayView<FTransform> Bones(&Poses[Person.Track * Bodies.BoneCount()], Bodies.BoneCount());

					if (Person.Person != INDEX_NONE)
					{
						Bodies.PoseAlive(*Poser, Person, Seconds, Question.Desk, Alive);
						Bones = Alive;
					}

					BodyVolumes::Pose(Volumes, Bones, Person.Placement, Into);
					Boxes[Index] = FPosed();

					for (int32 Volume = 0; Volume < Volumes.Num(); ++Volume)
					{
						Boxes[Index].Bundles[BundleOf(Volumes[Volume])].Add(Into[Volume]);
						Boxes[Index].All.Add(Into[Volume]);
					}
				}

				/**
				 * Looks two people over.
				 */
				const auto Look = [&](const int32 First, const int32 Second) {
					const TArray<FBodyVolume>& FirstVolumes = Bodies.Volumes(People[First].Body, People[First].bHoldsPhone);
					const TArray<FBodyVolume>& SecondVolumes = Bodies.Volumes(People[Second].Body, People[Second].bHoldsPhone);
					FPairMeetings* Into = nullptr;
					TStaticArray<bool, GroupCount * GroupCount> bMetNow(InPlace, false);

					for (int32 A = 0; A < FirstVolumes.Num(); ++A)
					{
						const int32 Bundle = BundleOf(FirstVolumes[A]);

						if (!Boxes[First].Bundles[Bundle].Meets(Boxes[Second].All))
						{
							continue;
						}

						for (int32 B = 0; B < SecondVolumes.Num(); ++B)
						{
							if (!Boxes[First].Bundles[Bundle].Meets(Boxes[Second].Bundles[BundleOf(SecondVolumes[B])]))
							{
								continue;
							}

							const FVolumeContact Contact = BodyVolumes::Contact(Posed[First * Stride + A], Posed[Second * Stride + B]);

							if (Contact.Depth <= Question.Allowed)
							{
								continue;
							}

							Into = Into ? Into : &Mine.FindOrAdd(FIntPoint(First, Second));
							const EGroup FirstGroup = GroupOf(FirstVolumes[A].Part);
							const EGroup SecondGroup = GroupOf(SecondVolumes[B].Part);
							const int32 Slot = static_cast<int32>(FirstGroup) * GroupCount + static_cast<int32>(SecondGroup);
							FMeeting& Meeting = (*Into)[Slot];
							Meeting.Moments += bMetNow[Slot] ? 0 : 1;
							bMetNow[Slot] = true;
							Meeting.SeenBy |= SeenBy(Eyes, Contact.Where, Contact.Depth);

							if (Contact.Depth > Meeting.Depth)
							{
								const int32 Lasted = Meeting.Moments;
								const uint32 Seen = Meeting.SeenBy;
								Meeting = {.First = First,
									.Second = Second,
									.FirstGroup = FirstGroup,
									.SecondGroup = SecondGroup,
									.Depth = Contact.Depth,
									.Seconds = static_cast<float>(Seconds),
									.Moments = Lasted,
									.Where = Contact.Where,
									.Away = Contact.Away,
									.SeenBy = Seen};
							}
						}
					}
				};

				for (const FIntPoint& Pair : Pairs)
				{
					if (Boxes[Pair.X].All.Meets(Boxes[Pair.Y].All))
					{
						Look(Pair.X, Pair.Y);
					}
				}
			}

			const FScopeLock Merging(&Lock);

			for (const TPair<FIntPoint, FPairMeetings>& Pair : Mine)
			{
				FPairMeetings& Into = Found.FindOrAdd(Pair.Key);

				for (int32 Slot = 0; Slot < GroupCount * GroupCount; ++Slot)
				{
					const FMeeting& From = Pair.Value[Slot];
					const int32 Lasted = Into[Slot].Moments + From.Moments;
					const uint32 Seen = Into[Slot].SeenBy | From.SeenBy;
					const bool bIsDeeper = From.Depth > Into[Slot].Depth || (From.Depth == Into[Slot].Depth && From.Seconds < Into[Slot].Seconds);
					Into[Slot] = bIsDeeper ? From : Into[Slot];
					Into[Slot].Moments = Lasted;
					Into[Slot].SeenBy = Seen;
				}
			}
		});

		TArray<FMeeting> Meetings;

		for (const TPair<FIntPoint, FPairMeetings>& Pair : Found)
		{
			for (const FMeeting& Meeting : Pair.Value)
			{
				if (Meeting.Moments > 0)
				{
					Meetings.Add(Meeting);
				}
			}
		}

		// In an order of their own, whichever thread found them first.
		Meetings.Sort([](const FMeeting& A, const FMeeting& B) {
			return MakeTuple(-A.Depth, A.First, A.Second, static_cast<int32>(A.FirstGroup), static_cast<int32>(A.SecondGroup)) < MakeTuple(-B.Depth, B.First, B.Second, static_cast<int32>(B.FirstGroup), static_cast<int32>(B.SecondGroup));
		});

		return Meetings;
	}

	FSelfMeeting Within(const TConstArrayView<FBodyVolume> Volumes, const TConstArrayView<FPosedVolume> Posed)
	{
		FSelfMeeting Deepest;

		for (int32 A = 0; A < Volumes.Num(); ++A)
		{
			for (int32 B = A + 1; B < Volumes.Num(); ++B)
			{
				if (!CanMeet(Volumes[A], Volumes[B]))
				{
					continue;
				}

				if (const FVolumeContact Contact = BodyVolumes::Contact(Posed[A], Posed[B]); Contact.Depth > Deepest.Depth)
				{
					Deepest = {.First = Volumes[A].Part, .Second = Volumes[B].Part, .Depth = Contact.Depth};
				}
			}
		}

		return Deepest;
	}

	TArray<FSelfMeeting> FindWithin(const FBodies& Bodies, const int32 BodyCount, const double Allowed)
	{
		TArray<FSelfMeeting> Deepest;
		Deepest.SetNum(CrowdMotion::TrackCount * BodyCount);

		ParallelFor(CrowdMotion::TrackCount, [&](const int32 Track) {
			const CrowdMotion::FTrackCharacter& Character = CrowdMotion::Character(Track);
			const TUniquePtr<FCrowdPose> Poser = Bodies.Poser();
			TArray<FTransform> Bones;
			TArray<FPosedVolume> Posed;
			Bones.SetNum(Bodies.BoneCount());
			Posed.SetNum(Bodies.MostVolumes());

			for (int32 Moment = 0; Moment < FMath::RoundToInt32(Score::LoopSeconds * MomentsPerSecond); ++Moment)
			{
				const double Seconds = static_cast<double>(Moment) / MomentsPerSecond;
				Bodies.Pose(*Poser, CrowdMotion::PoseAt(Character, Seconds, FCrowdState()), Character.bIsMirrored, Bones);

				for (int32 Body = 0; Body < BodyCount; ++Body)
				{
					const TArray<FBodyVolume>& Volumes = Bodies.Volumes(Body, Character.bHoldsPhone);
					const TArrayView<FPosedVolume> Into(Posed.GetData(), Volumes.Num());
					BodyVolumes::Pose(Volumes, Bones, FTransform::Identity, Into);

					if (FSelfMeeting Here = Within(Volumes, Into); Here.Depth > Deepest[Track * BodyCount + Body].Depth)
					{
						Here.Track = Track;
						Here.Body = Body;
						Here.Seconds = static_cast<float>(Seconds);
						Deepest[Track * BodyCount + Body] = Here;
					}
				}
			}
		});

		Deepest.RemoveAll([Allowed](const FSelfMeeting& Each) {
			return Each.Depth <= Allowed;
		});
		Deepest.StableSort([](const FSelfMeeting& A, const FSelfMeeting& B) {
			return A.Depth > B.Depth;
		});

		return Deepest;
	}
}

#endif
