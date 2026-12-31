#include "Score/ScoreSource.h"

#include "Score/Music.h"
#include "Stage/ShowSteps.h"

namespace Perihelion
{
	double IScoreSource::LengthSeconds() const
	{
		return Music().LengthSeconds();
	}

	double IScoreSource::Wrapped(const double Seconds) const
	{
		const double Length = LengthSeconds();

		if (Seconds >= 0.0 && Seconds < Length)
		{
			return Seconds;
		}

		// Taking whole rounds off leaves a moment on a step a rounding beside it, so it goes back onto that.
		constexpr double Rounding = 1e-9;
		const double Rest = FMath::Fmod(Seconds, Length);
		const double Within = Rest < 0.0 ? Rest + Length : Rest;
		const double OnStep = ShowSteps::MomentOf(ShowSteps::Nearest(Within));
		const double Moment = FMath::Abs(Within - OnStep) <= Rounding ? OnStep : Within;

		return Moment < Length ? Moment : 0.0;
	}
}
