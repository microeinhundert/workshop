#include "Clips/ClipLight.h"

namespace Perihelion
{
	void FClipLight::Add(TArray<FClipLight>& Lights, const FClipPlace& Clip, const double Light)
	{
		if (Light <= 0.0)
		{
			return;
		}

		if (FClipLight* const Known = Lights.FindByPredicate([&Clip](const FClipLight& Each) {
			return Each.Clip == Clip;
		}))
		{
			Known->Light += Light;

			return;
		}

		Lights.Add({.Clip = Clip, .Light = Light});
	}
}
