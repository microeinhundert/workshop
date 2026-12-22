#pragma once

#include "CoreMinimal.h"

/**
 * The volumetric fog's history, which the effects drop in the frames in which their light changes. The engine blends each frame's lit haze from nine tenths of the last frame's
 * (`r.VolumetricFog.HistoryWeight`): a denoiser, which smooths the few samples each cell takes but leaves a third of a flame's glow in the air ten frames after the flame is out, and comes as late
 * to its flash. No real haze does either. In a frame whose light changes the haze is lit afresh, with more samples to a cell (`r.VolumetricFog.HistoryMissSupersampleCount`); in every other the
 * weight stands as it was found.
 *
 * The weight is a console variable, since the engine drops the fog's history for a view only together with the upscaler's and Lumen's (the view's camera cut). It is written at a priority
 * below every setting a person makes for a run (`--set` of a capture, the command line, the console, a bench's variant), so theirs stands, and it goes back as this object ends. A line of the
 * settings files or a device profile would stand as well and keep the glow in the air without a word, so the log says so as an error.
 */
class FFogHistory
{
public:
	FFogHistory() = default;
	FFogHistory(const FFogHistory&) = delete;
	FFogHistory& operator=(const FFogHistory&) = delete;

	/**
	 * Gives the history back.
	 */
	~FFogHistory();

	/**
	 * Follows the light that lights the haze, lumens, in the frame about to be drawn: drops the history where it changed since the last call by more than an eye tells, and gives it back where it
	 * holds.
	 */
	void Follow(double Lumens);

	/**
	 * Gives the history back, and takes the light as steady at what it was.
	 */
	void Release();

	/**
	 * Gives the history back where no light was followed since the frame before this one, as in a world that stands still.
	 */
	void ReleaseWhereIdle();

private:
	/**
	 * The light last followed, lumens, and the engine's frame it was followed in.
	 */
	double Followed = 0.0;
	uint64 FollowedFrame = 0;

	/**
	 * The weight as it was found, while the history is dropped.
	 */
	TOptional<float> Found;

	/**
	 * Whether the log has been told that a setting nobody chose for this run keeps the history.
	 */
	bool bHasSaidSet = false;
};
