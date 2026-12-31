#include "Score/ScoreSource.h"

namespace Perihelion
{
	double IScoreSource::Wrapped(const double Seconds) const
	{
		const double Length = LengthSeconds();
		const double Within = FMath::Fmod(Seconds, Length);

		return Within < 0.0 ? Within + Length : Within;
	}
}
