#pragma once

#include "CoreMinimal.h"

#include "Effects/HeldSetting.h"

/**
 * The volumetric fog's history, which the effects drop in the frames in which their light changes.
 *
 * The engine blends each frame's lit haze from nine tenths of the last frame's (`r.VolumetricFog.HistoryWeight`): a
 * denoiser, which smooths the few samples each cell takes but holds a third of a flame's glow in the air ten frames
 * after the flame is out, and comes as late to its flash. No real haze does either. In a frame whose light changes
 * the haze is lit afresh, and since nothing smooths it there, each cell takes twice the samples of the lights; in every
 * other frame both settings stand as they were found.
 *
 * They are console variables (`FHeldSetting`), since the engine drops the fog's history for a view only together with
 * the upscaler's and Lumen's (the view's camera cut). A setting made for a run stands above them. A line of the
 * settings files or a device profile stands above them as well, and one that sets the weight would keep the glow in the
 * air without a word, so the log says so as an error.
 */
class FFogHistory
{
public:
	/**
	 * A history that is kept, with no light followed yet.
	 */
	FFogHistory() = default;

	/**
	 * Gives both settings back.
	 */
	~FFogHistory();

	/**
	 * Not copied: two of them would each give back the settings once.
	 */
	FFogHistory(const FFogHistory&) = delete;

	/**
	 * Not assigned, for the same reason.
	 */
	FFogHistory& operator=(const FFogHistory&) = delete;

	/**
	 * Follows the light that lights the haze, lumens, in the frame about to be drawn: drops the history where it
	 * changed since the last call by more than an eye tells, and gives it back where it holds.
	 */
	void Follow(double Lumens);

	/**
	 * Has the engine make the pipelines of the raised sample count before a flame needs them: raises the count for the
	 * first frames after the first call. The engine makes a pipeline as it first draws with it, which would hold up the
	 * first burst of a run, and its own way to make them at the start
	 * (`PrecacheComputePipelineStatesForGlobalShaders`) takes only those of the count that stands, and in an editor
	 * build none.
	 */
	void Warm();

	/**
	 * Gives both settings back at once.
	 */
	void Release();

	/**
	 * Gives both settings back where no light was followed since the frame before this one, as in a world that stands
	 * still.
	 */
	void ReleaseWhereIdle();

private:
	/**
	 * Gives the history back, and the sample count once its pipelines have been drawn with.
	 */
	void Settle();

	/**
	 * Says once, as an error, that a setting nobody chose for this run keeps the history.
	 */
	void SayWhereKept();

	/**
	 * How much of a frame's lit haze comes from the last frame's: none while the light changes.
	 */
	FHeldSetting Weight = FHeldSetting(TEXT("r.VolumetricFog.HistoryWeight"), 0.0f);

	/**
	 * How many samples of the lights each cell of the haze takes: the more of the two counts the engine has, while the
	 * history is dropped.
	 */
	FHeldSetting Samples = FHeldSetting(TEXT("r.MegaLights.Volume.NumSamplesPerVoxel"), 4.0f);

	/**
	 * The light last followed, lumens.
	 */
	double Followed = 0.0;

	/**
	 * The engine's frame the light was last followed in.
	 */
	uint64 FollowedFrame = 0;

	/**
	 * The engine's frame up to which the sample count stays raised for its pipelines, unset until the first call.
	 */
	TOptional<uint64> WarmUntil;

	/**
	 * Whether the log has been told that a setting nobody chose for this run keeps the history.
	 */
	bool bHasSaidSet = false;
};
