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
		const double Wanted = Asked.Share > 0.0 ? FMath::Min(Asked.Level, MostLight) : 0.0;

		// The swell goes on through the hold: a flash is over long before its glow is there. One whose
		// level sinks until the next is a flash too, so its glow holds as well, and does not pulse with it.
		if (Wanted >= Goal)
		{
			Goal = Wanted;
			Next = 0.0;
			SinceFlash = 0.0;
		}
		else
		{
			Next = FMath::Max(Next, Wanted);
			SinceFlash += WorldSeconds;
		}

		if (SinceFlash > HoldSeconds)
		{
			// Weaker flashes came in the hold: the glow sinks to theirs, not to the dark between two of them.
			Goal = Next;
			Next = 0.0;
			SinceFlash = 0.0;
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
