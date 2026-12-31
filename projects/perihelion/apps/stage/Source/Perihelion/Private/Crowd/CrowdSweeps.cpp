#include "Crowd/CrowdSweeps.h"

#if WITH_EDITOR

#include "Async/ParallelFor.h"

#include "Crowd/CrowdContacts.h"
#include "Crowd/CrowdMotion.h"
#include "Crowd/CrowdPose.h"
#include "PerihelionCrowd.h"
#include "Score/Music.h"
#include "Score/ScoreSource.h"

namespace Perihelion::CrowdSweeps
{
	namespace
	{
		/**
		 * How often a beat a track is looked at.
		 */
		constexpr int32 MomentsPerBeat = 40;

		/**
		 * The energies the desk is taken to hold.
		 */
		constexpr double HeldEnergies[] = {0.0, 0.25, 0.4, 0.55, 0.7, 0.85, 1.0};

		/**
		 * The poses a track is ever in, each once.
		 */
		TArray<CrowdMotion::FTrackPose> PosesOf(const CrowdMotion::FTrackCharacter& Track, const UPerihelionCrowd& Crowd)
		{
			TArray<CrowdMotion::FTrackPose> Poses;
			TSet<uint32> Seen;

			/**
			 * Keeps a pose the track has not been in.
			 */
			const auto Take = [&](const CrowdMotion::FTrackPose& Pose) {
				uint32 Key = 0;

				for (const CrowdMotion::FLayerPose& Layer : Pose.Layers)
				{
					if (Layer.Weight > 0.0)
					{
						const double Loop = Crowd.Clip(Layer.Motion).LoopBeats;
						const double Into = Layer.Beat - Loop * FMath::FloorToDouble(Layer.Beat / Loop);
						Key = HashCombineFast(Key, HashCombineFast(static_cast<uint32>(Layer.Motion) + 1, HashCombineFast(GetTypeHash(FMath::RoundToInt32(Into * 1000.0)), GetTypeHash(FMath::RoundToInt32(Layer.Weight * 1000.0)))));
					}

					Key = HashCombineFast(Key, 17);
				}

				bool bWasSeen = false;
				Seen.Add(Key, &bWasSeen);

				if (!bWasSeen)
				{
					Poses.Add(Pose);
				}
			};

			// The floor is settled for the built-in score, which has one tempo.
			const FMusic& Music = Score::BuiltIn()->Music();
			const double Moment = Music.SecondsAt(1.0) / MomentsPerBeat;

			for (int32 Index = 0; Index < FMath::RoundToInt32(Music.LengthSeconds() / Moment); ++Index)
			{
				Take(CrowdMotion::PoseAt(Track, Music, Index * Moment, FCrowdState()));
			}

			const int32 PhraseMoments = Music.Act(0).PhraseBeats * MomentsPerBeat;

			for (const double Energy : HeldEnergies)
			{
				for (int32 Index = 0; Index < PhraseMoments; ++Index)
				{
					// A phrase from the middle of the show, clear of the loop's seam.
					Take(CrowdMotion::PoseAt(Track, Music, (PhraseMoments + Index) * Moment, {.bIsEnergyHeld = true, .Energy = Energy}));
				}
			}

			return Poses;
		}

		/**
		 * Takes a ball into a sweep.
		 */
		void AddBall(FSweep& Sweep, const FVector3f& At, const float Radius)
		{
			const int32 Lowest = FMath::Clamp(FMath::FloorToInt32((At.Z - Radius) / LayerHeight), 0, LayerCount - 1);
			const int32 Highest = FMath::Clamp(FMath::FloorToInt32((At.Z + Radius) / LayerHeight), 0, LayerCount - 1);

			for (int32 Layer = Lowest; Layer <= Highest; ++Layer)
			{
				// As broad as the ball is where the layer comes nearest its middle.
				const float Foot = static_cast<float>(Layer * LayerHeight);
				const float Off = FMath::Max3(0.0f, Foot - At.Z, At.Z - Foot - static_cast<float>(LayerHeight));
				const float Broad = FMath::Sqrt(FMath::Max(0.0f, Radius * Radius - Off * Off));
				float* const Out = &Sweep.Out[Layer * WayCount];

				for (int32 Index = 0; Index < WayCount; ++Index)
				{
					const FVector2f Toward = Way(Index);
					Out[Index] = FMath::Max(Out[Index], At.X * Toward.X + At.Y * Toward.Y + Broad);
				}
			}
		}
	}

	FVector2f Way(const int32 Index)
	{
		static const TStaticArray<FVector2f, WayCount> Ways = []() {
			TStaticArray<FVector2f, WayCount> Made;

			for (int32 Each = 0; Each < WayCount; ++Each)
			{
				const double Angle = UE_DOUBLE_TWO_PI * Each / WayCount;
				Made[Each] = FVector2f(static_cast<float>(FMath::Cos(Angle)), static_cast<float>(FMath::Sin(Angle)));
			}

			return Made;
		}();

		return Ways[Index];
	}

	FSweeps::FSweeps(const UPerihelionCrowd& Crowd, const CrowdContacts::FBodies& Bodies) : BodyCount(Crowd.Bodies.Num())
	{
		Swept.SetNum(CrowdMotion::TrackCount * BodyCount);

		ParallelFor(CrowdMotion::TrackCount, [&](const int32 Track) {
			const CrowdMotion::FTrackCharacter& Character = CrowdMotion::Character(Track);
			const TUniquePtr<FCrowdPose> Poser = Bodies.Poser();
			TArray<FTransform> Bones;
			TArray<FPosedVolume> Posed;
			Bones.SetNum(Bodies.BoneCount());
			Posed.SetNum(Bodies.MostVolumes());

			for (const CrowdMotion::FTrackPose& Pose : PosesOf(Character, Crowd))
			{
				Bodies.Pose(*Poser, Pose, Character.bIsMirrored, Bones);

				for (int32 Body = 0; Body < BodyCount; ++Body)
				{
					const TArray<FBodyVolume>& Volumes = Bodies.Volumes(Body, Character.bHoldsPhone);
					FSweep& Sweep = Swept[Track * BodyCount + Body];
					BodyVolumes::Pose(Volumes, Bones, FTransform::Identity, TArrayView<FPosedVolume>(Posed.GetData(), Volumes.Num()));

					for (int32 Index = 0; Index < Volumes.Num(); ++Index)
					{
						const FPosedVolume& Volume = Posed[Index];
						const int32 Balls = 1 + FMath::CeilToInt32(FVector3f::Distance(Volume.Start, Volume.End) / 3.0f);

						for (int32 Ball = 0; Ball <= Balls; ++Ball)
						{
							const float Share = static_cast<float>(Ball) / static_cast<float>(Balls);
							AddBall(Sweep, FMath::Lerp(Volume.Start, Volume.End, Share), FMath::Lerp(Volume.StartRadius, Volume.EndRadius, Share));
						}
					}
				}
			}
		});
	}

	FSweep FSweeps::Standing(const int32 Track, const int32 Body, const FTransform& Placement) const
	{
		const FSweep& From = Of(Track, Body);
		const FVector Scale = Placement.GetScale3D();
		FSweep Stands;
		Stands.First = FMath::FloorToInt32(Placement.GetLocation().Z / LayerHeight);

		// Each direction as the body has it: between which two of its own, and how much longer its scale makes it.
		int32 Before[WayCount];
		float Shares[WayCount];
		float Longer[WayCount];

		for (int32 Index = 0; Index < WayCount; ++Index)
		{
			const FVector Own = Placement.GetRotation().UnrotateVector(FVector(Way(Index).X, Way(Index).Y, 0.0)) * Scale;
			const double Turn = FMath::Fmod(FMath::Atan2(Own.Y, Own.X) / UE_DOUBLE_TWO_PI + 1.0, 1.0) * WayCount;
			Before[Index] = FMath::FloorToInt32(Turn) % WayCount;
			Shares[Index] = static_cast<float>(FMath::Frac(Turn));
			Longer[Index] = static_cast<float>(Own.Size2D());
		}

		for (int32 Layer = 0; Layer < LayerCount; ++Layer)
		{
			// The body's own layers that come into this one.
			const double Foot = (Stands.First + Layer) * LayerHeight - Placement.GetLocation().Z;
			const int32 Lowest = FMath::Clamp(FMath::FloorToInt32(Foot / Scale.Z / LayerHeight), 0, LayerCount - 1);
			const int32 Highest = FMath::Clamp(FMath::FloorToInt32((Foot + LayerHeight - 0.01) / Scale.Z / LayerHeight), Lowest, LayerCount - 1);

			for (int32 Each = Lowest; Each <= Highest; ++Each)
			{
				const float* const Out = &From.Out[Each * WayCount];

				if (Out[0] <= Nowhere)
				{
					continue;
				}

				for (int32 Index = 0; Index < WayCount; ++Index)
				{
					float& Reaches = Stands.Out[Layer * WayCount + Index];
					Reaches = FMath::Max(Reaches, Longer[Index] * FMath::Lerp(Out[Before[Index]], Out[(Before[Index] + 1) % WayCount], Shares[Index]));
				}
			}
		}

		return Stands;
	}

	FOverlap Overlap(const FSweep& First, const FSweep& Second, const FVector2f& Offset)
	{
		TStaticArray<float, WayCount> Along;
		int32 Toward = 0;

		for (int32 Index = 0; Index < WayCount; ++Index)
		{
			Along[Index] = FVector2f::DotProduct(Offset, Way(Index));
			Toward = Along[Index] > Along[Toward] ? Index : Toward;
		}

		FOverlap Deepest;

		for (int32 Layer = FMath::Max(First.First, Second.First); Layer < FMath::Min(First.First, Second.First) + LayerCount; ++Layer)
		{
			const float* const A = &First.Out[(Layer - First.First) * WayCount];
			const float* const B = &Second.Out[(Layer - Second.First) * WayCount];

			// Most neighbours are apart straight toward each other already, or lie no deeper there than elsewhere.
			if (A[0] <= Nowhere || B[0] <= Nowhere || Along[Toward] - A[Toward] - B[(Toward + WayCount / 2) % WayCount] >= -Deepest.Depth)
			{
				continue;
			}

			// Two shapes that bulge everywhere are apart where one direction shows a gap between them.
			float Gap = Nowhere;
			int32 Widest = 0;

			for (int32 Index = 0; Index < WayCount; ++Index)
			{
				const float Here = Along[Index] - A[Index] - B[(Index + WayCount / 2) % WayCount];
				Widest = Here > Gap ? Index : Widest;
				Gap = FMath::Max(Gap, Here);
			}

			if (-Gap > Deepest.Depth)
			{
				Deepest = {.Depth = -Gap, .Away = -Way(Widest)};
			}
		}

		return Deepest;
	}
}

#endif
