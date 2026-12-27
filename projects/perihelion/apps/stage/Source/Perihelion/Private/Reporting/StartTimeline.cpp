#include "Reporting/StartTimeline.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * What is done from a moment on.
		 */
		struct FWork
		{
			/**
			 * What kind of work it is.
			 */
			const TCHAR* Operation;

			/**
			 * What is done.
			 */
			const TCHAR* Description;
		};

		/**
		 * The work that begins at each moment but the last, in their order.
		 */
		constexpr FWork Works[] = {
			{TEXT("engine.configure"), TEXT("Read the settings and find the plugins")},
			{TEXT("engine.load"), TEXT("Start the renderer and load the modules")},
			{TEXT("engine.init"), TEXT("Start the engine and its subsystems")},
			{TEXT("engine.browse"), TEXT("Open the game's window and find the map")},
			{TEXT("map.load"), TEXT("Load the map and build the stage")},
			{TEXT("stage.first_frame"), TEXT("Draw the first frame")},
		};

		static_assert(UE_ARRAY_COUNT(Works) + 1 == static_cast<uint32>(EStartMoment::Count), "Every moment but the last begins some work.");
	}

	FStartTimeline& FStartTimeline::OfThisProcess()
	{
		static FStartTimeline Timeline;

		return Timeline;
	}

	void FStartTimeline::Note(const EStartMoment Moment, const double Seconds)
	{
		TOptional<double>& Noted = Moments[static_cast<int32>(Moment)];

		if (!Noted.IsSet())
		{
			Noted = Seconds;
		}
	}

	TArray<FStartPart> FStartTimeline::Parts() const
	{
		TArray<FStartPart> Parts;

		for (int32 Index = 0; Index < Moments.Num(); ++Index)
		{
			const TOptional<double>& Moment = Moments[Index];

			if (!Moment.IsSet())
			{
				continue;
			}

			if (!Parts.IsEmpty())
			{
				Parts.Last().End = Moment.GetValue();
			}

			if (Index < static_cast<int32>(EStartMoment::Ready))
			{
				Parts.Add({.Operation = Works[Index].Operation, .Description = Works[Index].Description, .Beginning = Moment.GetValue(), .End = Moment.GetValue()});
			}
		}

		return Parts;
	}
}
