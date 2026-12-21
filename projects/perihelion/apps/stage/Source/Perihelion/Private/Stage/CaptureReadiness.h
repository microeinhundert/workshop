#pragma once

#include "CoreMinimal.h"

/**
 * What a frozen stage waits for before the engine's agent capture counts its settle frames: the renderer's pipeline states. A primitive whose pipeline state is still compiling is not drawn
 * (`r.PSOPrecache.ProxyCreationWhenPSOReady`), and the capture's barrier waits for the shader compiler, the asset compiler and streaming but not for these, so a capture 30 frames on drew the
 * LED wall, beams and screens or left them out by how far the pipelines had come: two captures of one frozen moment differed by 4.2/255 on the wall, against 0.18/255 with that gate off.
 */
namespace Perihelion::CaptureReadiness
{
	/** How long a frozen stage waits for the pipelines in all, seconds; past it the stage says the frame may be incomplete and lets the capture go on. */
	inline constexpr double LongestWaitSeconds = 120.0;

	/** How long one look at the pipelines sleeps before the next, seconds. */
	inline constexpr double StepSeconds = 0.01;

	/** One wait: how long it took, and whether the work was done within its limit. */
	struct FWait
	{
		/** The seconds waited. */
		double Seconds = 0.0;

		/** Whether nothing was left busy at the end. */
		bool bIsReady = true;
	};

	/** Waits while `IsBusy` answers true, sleeping `StepSeconds` between looks, at most `LimitSeconds` by the clock `Now` (seconds), and telling the engine's hang watch the game thread is alive. */
	FWait WaitWhile(TFunctionRef<bool()> IsBusy, double LimitSeconds, TFunctionRef<double()> Now, TFunctionRef<void(double)> Sleep);
}
