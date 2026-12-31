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
		return ShowSteps::Wrapped(Seconds, LengthSeconds());
	}
}
