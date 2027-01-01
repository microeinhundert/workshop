#include "HallSound/PictureDelay.h"

#include "HAL/PlatformTime.h"
#include "Misc/CoreDelegates.h"
#include "RHICommandList.h"
#include "RenderingThread.h"

namespace Perihelion
{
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

	void FPictureDelay::Settle()
	{
		const double Now = FPlatformTime::Seconds();

		if (LastSettledAt)
		{
			Stands = Expect(Stands, Now - *LastSettledAt, StoodBefore++);
		}

		LastSettledAt = Now;

		ENQUEUE_RENDER_COMMAND(PerihelionSettlePicture)([This = AsShared(), Now](FRHICommandListImmediate& /*Commands*/) {
			This->SettledAt = Now;
		});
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

		if (!SettledAt)
		{
			return;
		}

		const FGPUFenceRHIRef Done = RHICreateGPUFence(TEXT("PerihelionPicture"));
		FRHICommandListExecutor::GetImmediateCommandList().WriteGPUFence(Done);
		Pictures.Add({.Done = Done, .SettledAt = *SettledAt});
		SettledAt.Reset();
	}

	void FPictureDelay::TakeDone()
	{
		while (!Pictures.IsEmpty() && Pictures[0].Done->Poll())
		{
			Taken.store(Expect(Taken.load(std::memory_order_relaxed), FPlatformTime::Seconds() - Pictures[0].SettledAt, TakenBefore++), std::memory_order_relaxed);
			Pictures.RemoveAt(0);
		}
	}
}
