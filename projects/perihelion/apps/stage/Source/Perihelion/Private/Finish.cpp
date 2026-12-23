#include "Finish.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The finishes' names, by id.
		 */
		constexpr const TCHAR* FinishNames[FinishCount] = {
			TEXT("CoatedBody"),
			TEXT("MachinedTrim"),
			TEXT("Matte"),
			TEXT("PerforatedGrille"),
			TEXT("LitControlCyan"),
			TEXT("LitControlAmber"),
			TEXT("LitControlGreen"),
			TEXT("StageTintedMarker"),
			TEXT("LensGlass"),
			TEXT("WaveformScreen"),
			TEXT("MeterBars"),
			TEXT("RedAnodised"),
			TEXT("BrushedAluminium"),
			TEXT("DarkComposite"),
			TEXT("FineGrille"),
			TEXT("Brass"),
			TEXT("DeskSheet"),
		};
	}

	const TCHAR* FinishName(const EFinish Finish)
	{
		return FinishNames[static_cast<int32>(Finish)];
	}

	TOptional<EFinish> FinishFromId(const int32 Id)
	{
		if (Id < 0 || Id >= FinishCount)
		{
			return {};
		}

		return static_cast<EFinish>(Id);
	}
}
