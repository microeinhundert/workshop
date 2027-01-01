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

		if (LastSettledAt)
		{
			Stands = Expect(Stands, Now - *LastSettledAt, StoodBefore++);
		}

		LastSettledAt = Now;

		ENQUEUE_RENDER_COMMAND(PerihelionSettlePicture)([This = AsShared(), Now, Frame = GFrameCounter](FRHICommandListImmediate& /*Commands*/) {
			This->Rendered = FPicture{.SettledAt = Now, .Frame = Frame};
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
		const double Takes = Taken.load(std::memory_order_relaxed);

		return Takes > 0.0 ? Takes + Stands / 2.0 : 0.0;
	}

	double FPictureDelay::Expect(const double Expected, const double Measured, const int32 Before)
	{
		return FMath::Lerp(Expected, FMath::Clamp(Measured, 0.0, LongestSeconds), FMath::Max(Share, 1.0 / (Before + 1.0)));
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
			Taken.store(Expect(Taken.load(std::memory_order_relaxed), Now - Pictures[0].SettledAt, TakenBefore++), std::memory_order_relaxed);
			UE_LOGFMT(LogPerihelionPictures, Verbose, "Picture {Frame} is done at {Done} s.", Pictures[0].Frame, Now);
			Pictures.RemoveAt(0);
		}
	}
}
