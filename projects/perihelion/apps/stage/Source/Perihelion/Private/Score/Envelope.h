#pragma once

#include "CoreMinimal.h"

/** The score's fade shapes. */
namespace Perihelion::Envelope
{
	/** A quintic fade from 0 at `Start` to 1 at `End`, flat in its first and second derivative at both ends: the score's soft fade. */
	inline double SoftFade(const double X, const double Start, const double End)
	{
		const double Unit = FMath::Clamp((X - Start) / (End - Start), 0.0, 1.0);

		return Unit * Unit * Unit * (Unit * (Unit * 6.0 - 15.0) + 10.0);
	}

	/** A cubic fade from 0 at `Start` to 1 at `End`. */
	inline double Fade(const double X, const double Start, const double End)
	{
		return FMath::SmoothStep(Start, End, X);
	}

	/** A raised cosine, 0 to 1, peaking where the angle (radians) is a whole turn. */
	inline double Crest(const double Angle)
	{
		return 0.5 + 0.5 * FMath::Cos(Angle);
	}
}
