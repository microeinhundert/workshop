#include "Stage/SoftenedLight.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The light a fading glow goes out at, a share of the light's full: a fiftieth of a glow at its most.
		 */
		constexpr double OutAt = 0.001;
	}

	double FSoftenedLight::Play(const FAsked& Asked, const double WorldSeconds)
	{
		if (Asked.bFlashes)
		{
			Glow(Asked, WorldSeconds);
		}
		else
		{
			Follow(Asked.Level * Asked.Share, WorldSeconds);
		}

		return *Light;
	}

	void FSoftenedLight::Glow(const FAsked& Asked, const double WorldSeconds)
	{
		// The swell goes on through the hold: a flash is over long before its glow is there.
		if (Asked.Level * Asked.Share > 0.0)
		{
			Goal = FMath::Min(Asked.Level, MostLight);
			SinceFlash = 0.0;
		}
		else
		{
			SinceFlash += WorldSeconds;
			Goal = SinceFlash > HoldSeconds ? 0.0 : Goal;
		}

		const double Before = Light.Get(Goal);
		const double Faded = Goal + (Before - Goal) * FMath::Exp(-WorldSeconds / FadeSeconds);
		Light = Before < Goal ? FMath::Min(Before + SwellASecond * WorldSeconds, Goal) : Faded;

		if (Goal == 0.0 && *Light < OutAt)
		{
			Light = 0.0;
		}

		bIsStruck = false;
	}

	void FSoftenedLight::Follow(const double Asked, const double WorldSeconds)
	{
		const double Before = Light.Get(Asked);
		bIsStruck = Asked > Before && (bIsStruck || Asked - Before > Strike);
		Light = bIsStruck ? FMath::Min(Before + SwellASecond * WorldSeconds, Asked) : Asked;
		Goal = 0.0;
	}
}
