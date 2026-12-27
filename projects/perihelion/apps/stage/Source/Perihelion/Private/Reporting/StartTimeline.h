#pragma once

#include "Containers/Array.h"
#include "Containers/StaticArray.h"
#include "Misc/Optional.h"

namespace Perihelion
{
	/**
	 * The moments the stage's start passes, in their order.
	 */
	enum class EStartMoment : uint8
	{
		/**
		 * The process started.
		 */
		Process,

		/**
		 * The engine has read its settings and found its plugins, and loads the first of them.
		 */
		Configured,

		/**
		 * The renderer runs, the modules are loaded and the engine itself starts; from here on faults are reported.
		 */
		Loaded,

		/**
		 * The engine has started.
		 */
		Started,

		/**
		 * The stage's map begins to load.
		 */
		MapOpened,

		/**
		 * The map is loaded and the stage plays.
		 */
		MapLoaded,

		/**
		 * The first frame is drawn, after which the stage answers Remote Control.
		 */
		Ready,

		/**
		 * How many there are.
		 */
		Count
	};

	/**
	 * A part of the stage's start.
	 */
	struct FStartPart
	{
		/**
		 * What kind of work it is, in the dotted form a trace names one in.
		 */
		const TCHAR* Operation = TEXT("");

		/**
		 * What is done in it.
		 */
		const TCHAR* Description = TEXT("");

		/**
		 * When it begins, seconds of the engine's clock.
		 */
		double Beginning = 0.0;

		/**
		 * When it ends, seconds of the same clock.
		 */
		double End = 0.0;
	};

	/**
	 * When the stage's start passed its moments, which its trace is made of once the last one has passed.
	 */
	class FStartTimeline
	{
	public:
		/**
		 * The timeline of this process, which only the game thread notes and reads.
		 */
		static FStartTimeline& OfThisProcess();

		/**
		 * Notes when a moment passed, in seconds of the engine's clock; the first time counts.
		 */
		void Note(EStartMoment Moment, double Seconds);

		/**
		 * The parts of the start, each from a moment to the next one that was noted, in their order.
		 */
		TArray<FStartPart> Parts() const;

	private:
		/**
		 * When each moment passed, in their order; none for one that has not.
		 */
		TStaticArray<TOptional<double>, static_cast<uint32>(EStartMoment::Count)> Moments;
	};
}
