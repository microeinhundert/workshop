#include "HallSound/PictureDelay.h"

#include "HAL/PlatformTime.h"
#include "Logging/StructuredLog.h"
#include "Misc/CoreDelegates.h"
#include "RHICommandList.h"
#include "RenderingThread.h"

#include "Score/Opening.h"
#include "Stage/ShowMoment.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * Each picture, for `stage sync pictures`: a line for the
		 * moment it shows and one for when it is done, once verbose.
		 */
		DEFINE_LOG_CATEGORY_STATIC(LogPerihelionPictures, Log, All);
	}

	TSharedRef<FPictureDelay> FPictureDelay::Measure()
	{
		const TSharedRef<FPictureDelay> Delay = MakeShared<FPictureDelay>();

		// The rendering thread calls them, so they are bound there. What
		// is bound holds no count: it ends with the last reference.
		ENQUEUE_RENDER_COMMAND(PerihelionMeasurePictures)([Delay](FRHICommandListImmediate& /*Commands*/) {
			FCoreDelegates::OnBeginFrameRT.AddSP(Delay, &FPictureDelay::TakeDone);
			FCoreDelegates::OnEndFrameRT.AddSP(Delay, &FPictureDelay::EndFrame);
		});

		return Delay;
	}

	bool FPictureDelay::IsLogged()
	{
		return UE_LOG_ACTIVE(LogPerihelionPictures, Verbose);
	}

	void FPictureDelay::Settle()
	{
		const double Now = FPlatformTime::Seconds();
		LastSettledAt = Now;

		LastDone.SwapReadBuffers();
		const FDone Done = LastDone.Read();
		Expected = Done.Pace > 0.0 ? Expect(Done.At, Done.Pace, GFrameCounter - Done.Frame, Now) : 0.0;

		ENQUEUE_RENDER_COMMAND(PerihelionSettlePicture)([This = AsShared(), Frame = GFrameCounter](FRHICommandListImmediate& /*Commands*/) {
			This->Rendered = FPicture{.Frame = Frame};
		});
	}

	void FPictureDelay::LogShown(const FShowMoment& Shown, const TOptional<double> Heard) const
	{
		if (!Heard || !LastSettledAt)
		{
			return;
		}

		// Both from the show's first beat on, so the opening's moments are negative.
		const double Light = Shown.OpeningSeconds ? *Shown.OpeningSeconds - Opening::LengthSeconds : Shown.SinceStart();
		const double Sound = *Heard - Opening::LengthSeconds;
		UE_LOGFMT(LogPerihelionPictures, Verbose, "Picture {Frame} shows {Light} s and hears {Sound} s at {Settled} s.", GFrameCounter, Light, Sound, *LastSettledAt);
	}

	double FPictureDelay::Seconds() const
	{
		return Expected;
	}

	double FPictureDelay::Expect(const double LastDoneAt, const double Pace, const uint64 OnTheWay, const double Now)
	{
		const double Takes = LastDoneAt + static_cast<double>(OnTheWay) * Pace - Now;

		// The pace is what the slowest step of a picture takes, so none is done sooner, were those before it overdue.
		return FMath::Min(FMath::Max(Takes, Pace) + Pace / 2.0, LongestSeconds);
	}

	double FPictureDelay::PaceOf(const TConstArrayView<double> DoneAt)
	{
		if (DoneAt.Num() <= PacePictures)
		{
			return 0.0;
		}

		double Steps = 0.0;

		for (int32 Picture = DoneAt.Num() - PacePictures; Picture < DoneAt.Num(); ++Picture)
		{
			Steps += FMath::Min(DoneAt[Picture] - DoneAt[Picture - 1], LongestSeconds);
		}

		return Steps / PacePictures;
	}

	void FPictureDelay::EndFrame()
	{
		TakeDone();

		if (!Rendered)
		{
			return;
		}

		Rendered->Done = RHICreateGPUFence(TEXT("PerihelionPicture"));
		FRHICommandListExecutor::GetImmediateCommandList().WriteGPUFence(Rendered->Done);
		Pictures.Add(*Rendered);
		Rendered.Reset();
	}

	void FPictureDelay::TakeDone()
	{
		while (!Pictures.IsEmpty() && Pictures[0].Done->Poll())
		{
			const double Now = FPlatformTime::Seconds();

			if (DoneAt.Num() > PacePictures)
			{
				DoneAt.RemoveAt(0);
			}

			DoneAt.Add(Now);
			LastDone.WriteAndSwap({.Frame = Pictures[0].Frame, .At = Now, .Pace = PaceOf(DoneAt)});
			UE_LOGFMT(LogPerihelionPictures, Verbose, "Picture {Frame} is done at {Done} s.", Pictures[0].Frame, Now);
			Pictures.RemoveAt(0);
		}
	}
}
