#include "Stage/FlashReview.h"

#include "Algo/AnyOf.h"
#include "Algo/BinarySearch.h"
#include "Algo/Transform.h"
#include "Async/ParallelFor.h"

#include "Stage/MeasuredPicture.h"
#include "Stage/Playback.h"
#include "Stage/Programmer.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The most threads that ask for steps at once: a show that plays meanwhile must still find threads of its own.
		 */
		constexpr int32 MostThreads = 4;

		/**
		 * How many steps are asked for at a time. A frame is large, so
		 * they are few, and the same frames are filled again and again.
		 */
		constexpr int32 StepsAtATime = 88;

		/**
		 * How many steps lie between two standings that are kept: ten seconds. Each
		 * holds the room's lights, and what a change reaches is played from the last one before it.
		 */
		constexpr int32 StepsAStanding = 5 * StepsAtATime;

		/**
		 * How long a light goes on after the Clip that lit it, seconds, at the most: a flame burns out.
		 */
		constexpr double GoesOnFor = 5.0;

		/**
		 * The least a Clip brightens, as a share of the one that does the most,
		 * for a flash to be its too: a wash that fades in meanwhile is none.
		 */
		constexpr double LeastShare = 0.1;
	}

	FFlashReview::FFlashReview(TSharedRef<const FLoadedScore> InScore) : Reviewed(MoveTemp(InScore)), StepCount(ShowSteps::From(Reviewed->LengthSeconds()))
	{
	}

	const TSharedRef<const FLoadedScore>& FFlashReview::Score() const
	{
		return Reviewed;
	}

	TConstArrayView<FFlashReview::FLeftOut> FFlashReview::LeftOut() const
	{
		return Found;
	}

	TArray<FPerihelionFlashesOfClips> FFlashReview::ByClips() const
	{
		TArray<FPerihelionFlashesOfClips> Together;
		TMap<TTuple<TArray<FString>, TArray<FString>>, int32> Places;

		for (const FLeftOut& Flash : Found)
		{
			TTuple<TArray<FString>, TArray<FString>> Of(Flash.Clips, Flash.TooSoonAfter);
			const int32* const Known = Places.Find(Of);
			const int32 Place = Known ? *Known : Together.Add({.Clips = Of.Get<0>(), .TooSoonAfter = Of.Get<1>()});
			Together[Place].Beats.Add(Flash.Beat);

			if (!Known)
			{
				Places.Add(MoveTemp(Of), Place);
			}
		}

		return Together;
	}

	int32 FFlashReview::StepsPlayed() const
	{
		return Played;
	}

	bool FFlashReview::Run(const FFlashReview* const Before, const std::atomic<bool>& bIsStopped)
	{
		if (!Now && !Begin(Before))
		{
			return true;
		}

		TArray<FShowFrame> Frames;
		Frames.SetNum(StepsAtATime);

		while (Now->Step < StepCount)
		{
			const TArrayView<FShowFrame> Next = MakeArrayView(Frames).Left(FMath::Min(StepsAtATime, StepCount - Now->Step));

			if (!Ask(Now->Step, Next, bIsStopped))
			{
				return false;
			}

			if (Now->Step % StepsAStanding == 0)
			{
				if (Before && Now->Step >= LastChanged && TakeRest(*Before))
				{
					break;
				}

				Standings.Add(*Now);
			}

			for (const FShowFrame& Frame : Next)
			{
				Play(Frame);
			}
		}

		Now.Reset();

		return true;
	}

	bool FFlashReview::Begin(const FFlashReview* const Before)
	{
		if (!Before)
		{
			StartOver();

			return true;
		}

		const TOptional<FBeatSpan> Changed = Before->Reviewed->ChangesTo(*Reviewed);

		if (!Changed)
		{
			Found = Before->Found;
			Standings = Before->Standings;

			return false;
		}

		const FMusic& Music = Reviewed->Music();
		const double Length = Reviewed->LengthSeconds();
		LastChanged = ShowSteps::From(FMath::Min(Music.SecondsAt(Changed->End) + GoesOnFor, Length));
		TakeOver(*Before, ShowSteps::Nearest(FMath::Clamp(Music.SecondsAt(Changed->Start), 0.0, Length)) - 1);

		return true;
	}

	void FFlashReview::StartOver()
	{
		Now = MakeUnique<FStanding>();
		const TUniquePtr<FShowFrame> Dark = MakeUnique<FShowFrame>();
		Now->Lights.Play(*Dark, {.DeviceSeconds = FDeviceSeconds(ShowSteps::MomentOf(-1))});
	}

	void FFlashReview::TakeOver(const FFlashReview& Before, const int32 FirstChanged)
	{
		const int32 Reached = Algo::UpperBoundBy(Before.Standings, FirstChanged, &FStanding::Step) - 1;

		if (Reached < 0)
		{
			StartOver();

			return;
		}

		Now = MakeUnique<FStanding>(Before.Standings[Reached]);
		Standings = TArray<FStanding>(MakeArrayView(Before.Standings).Left(Reached));
		Found = TArray<FLeftOut>(MakeArrayView(Before.Found).Left(Algo::LowerBoundBy(Before.Found, Now->Step, &FLeftOut::Step)));
	}

	bool FFlashReview::TakeRest(const FFlashReview& Before)
	{
		const int32 Same = Algo::LowerBoundBy(Before.Standings, Now->Step, &FStanding::Step);

		if (!Before.Standings.IsValidIndex(Same) || Before.Standings[Same].Step != Now->Step || !Now->Lights.GoesOnLike(Before.Standings[Same].Lights))
		{
			return false;
		}

		Standings.Append(MakeArrayView(Before.Standings).RightChop(Same));
		Found.Append(MakeArrayView(Before.Found).RightChop(Algo::LowerBoundBy(Before.Found, Now->Step, &FLeftOut::Step)));

		return true;
	}

	bool FFlashReview::Ask(const int32 First, const TArrayView<FShowFrame> Frames, const std::atomic<bool>& bIsStopped) const
	{
		const FPlayback Playback(Reviewed);
		const FProgrammer Programmer(Reviewed);
		const int32 StepsAThread = FMath::DivideAndRoundUp(Frames.Num(), MostThreads);
		// Told to stop and to go on again, it may no longer be told to stop once the threads have ended.
		std::atomic<bool> bAreWhole = true;
		ParallelFor(TEXT("FlashReview.Ask"), MostThreads, 1, [&Playback, &Programmer, &Frames, &bIsStopped, &bAreWhole, First, StepsAThread](const int32 Thread) {
			FMeasuredPicture Measured;

			for (int32 Place = Thread * StepsAThread; Place < FMath::Min((Thread + 1) * StepsAThread, Frames.Num()); ++Place)
			{
				if (bIsStopped)
				{
					bAreWhole = false;
					break;
				}

				const double Seconds = ShowSteps::MomentOf(First + Place);
				FShowFrame& Frame = Frames[Place];
				Frame = Programmer.FrameUnderHeads(Programmer.StateOver(Playback.StateAt({.Seconds = Seconds}), 1.0), FDeviceSeconds(Seconds), 0.0);
				Programmer.LayHeadsAndScreens(Frame, Measured);
			}
		}, EParallelForFlags::BackgroundPriority);

		return bAreWhole;
	}

	void FFlashReview::Play(const FShowFrame& Frame)
	{
		const double Seconds = ShowSteps::MomentOf(Now->Step);
		FFlashWitness Seen;
		Now->Lights.Play(Frame, {.DeviceSeconds = FDeviceSeconds(Seconds), .WorldSeconds = 1.0 / ShowSteps::ASecond}, &Seen);

		if (!Seen.LeftOut.IsEmpty())
		{
			FLeftOut& Flash = Found.Add_GetRef({.Step = Now->Step, .Clips = ClipsOf(Seen.LeftOut, Now->Step)});
			Flash.Beat = FMath::RoundToDouble(Reviewed->Music().BeatAt(BeganAt(Seen.LeftOut, Flash.Clips)) * 1000.0) / 1000.0;
			Flash.TooSoonAfter = ClipsBefore(Seen.TooSoonAfter, Now->Passed, Flash.Clips);
		}

		if (!Seen.Begun.IsEmpty())
		{
			Now->Passed.Add({.Step = Now->Step, .Begun = MoveTemp(Seen.Begun), .Rises = MoveTemp(Seen.Passed)});
		}

		// A flash may have begun some steps before the one that it is counted in.
		constexpr double RememberedSeconds = 6.0;
		Now->Passed.RemoveAll([Seconds](const FPassedStep& Passed) {
			return ShowSteps::MomentOf(Passed.Step) < Seconds - RememberedSeconds;
		});
		++Now->Step;
		++Played;
	}

	double FFlashReview::BeganAt(const TConstArrayView<FFlashWitness::FRise> Rises, const TConstArrayView<FString> Clips) const
	{
		const double Seconds = ShowSteps::MomentOf(Now->Step);
		double Began = Seconds;

		for (const FFlashWitness::FRise& Rise : Rises)
		{
			const bool bIsTheirs = Clips.IsEmpty() || Algo::AnyOf(Reviewed->Brightening(FRoomLights::LightAt(Rise.Source), Now->Step, Rise.Before, Rise.Light), [this, &Clips](const FClipLight& Each) {
				return Clips.Contains(Reviewed->ClipAt(Each.Clip).Id);
			});

			if (bIsTheirs)
			{
				Began = FMath::Min(Began, Now->Lights.BeganAt(Rise.Source).Get(FDeviceSeconds(Seconds)).Value);
			}
		}

		return Began;
	}

	TArray<FString> FFlashReview::ClipsBefore(const TConstArrayView<FFlashWitness::FCountedFlash> Flashes, const TConstArrayView<FPassedStep> Passed, const TConstArrayView<FString> Without) const
	{
		TArray<FString> Clips;

		for (const FPassedStep& Step : Passed)
		{
			const TArray<FFlashWitness::FRise> Rises = Step.Rises.FilterByPredicate([&Step, &Flashes](const FFlashWitness::FRise& Rise) {
				return Algo::AnyOf(Step.Begun, [&Flashes, &Rise](const FFlashWitness::FCountedFlash& Flash) {
					return Flashes.Contains(Flash) && FRoomLights::IsIn(Rise.Source, Flash.Groups);
				});
			});

			for (const FString& Clip : ClipsOf(Rises, Step.Step))
			{
				if (!Without.Contains(Clip))
				{
					Clips.AddUnique(Clip);
				}
			}
		}

		return Clips;
	}

	TArray<FString> FFlashReview::ClipsOf(const TConstArrayView<FFlashWitness::FRise> Rises, const int32 Step) const
	{
		TArray<FClipLight> Brightened;

		for (const FFlashWitness::FRise& Rise : Rises)
		{
			for (const FClipLight& Each : Reviewed->Brightening(FRoomLights::LightAt(Rise.Source), Step, Rise.Before, Rise.Light))
			{
				FClipLight::Add(Brightened, Each.Clip, Each.Light);
			}
		}

		Brightened.StableSort([](const FClipLight& One, const FClipLight& Other) {
			return One.Light > Other.Light;
		});
		TArray<FString> Clips;

		for (const FClipLight& Each : Brightened)
		{
			if (Each.Light >= LeastShare * Brightened[0].Light)
			{
				Clips.Add(Reviewed->ClipAt(Each.Clip).Id);
			}
		}

		return Clips;
	}
}
