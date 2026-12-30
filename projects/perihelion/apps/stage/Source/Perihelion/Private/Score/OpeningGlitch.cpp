#include "Score/OpeningGlitch.h"

#include "Score/Opening.h"

namespace Perihelion::Opening
{
	namespace
	{
		/**
		 * The steps: two jolts, and then faster and faster until the sun is whole on its beat, which one more shakes.
		 */
		constexpr FGlitchStep Steps[] = {
			{.Beat = 18.5, .Sun = 0.0, .Torn = 0.22},
			{.Beat = 18.75, .Sun = 0.0, .Torn = 0.0},
			{.Beat = 19.0, .Sun = 0.12, .Torn = 0.4},
			{.Beat = 19.25, .Sun = 0.12, .Torn = 0.25},
			{.Beat = 19.5, .Sun = 0.3, .Torn = 0.6},
			{.Beat = 19.625, .Sun = 0.45, .Torn = 0.75},
			{.Beat = 19.75, .Sun = 0.62, .Torn = 0.85},
			{.Beat = 19.875, .Sun = 0.8, .Torn = 1.0},
			{.Beat = CrossingBeat, .Sun = 1.0, .Torn = 0.0},
			{.Beat = 20.25, .Sun = 1.0, .Torn = 0.18},
			{.Beat = 20.375, .Sun = 1.0, .Torn = 0.0},
		};
	}

	TConstArrayView<FGlitchStep> GlitchSteps()
	{
		return Steps;
	}

	TOptional<int32> GlitchAt(const double Beat)
	{
		if (Beat < Steps[0].Beat || Beat >= Steps[UE_ARRAY_COUNT(Steps) - 1].Beat)
		{
			return {};
		}

		int32 Step = 0;

		while (Steps[Step + 1].Beat <= Beat)
		{
			++Step;
		}

		return Step;
	}

	double SunRisenAt(const double Beat)
	{
		return FMath::SmoothStep(Steps[0].Beat, CrossingBeat, Beat);
	}
}
