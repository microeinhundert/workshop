#include "Image/SensorNoise.h"

namespace Perihelion::SensorNoise
{
	namespace
	{
		/**
		 * The sensitivity at which the camera holds its maker's figure, ISO: a live system camera's at no gain.
		 */
		constexpr double RatedIso = 1000.0;

		/**
		 * How far under white its electronics' noise lies there, decibels: the maker's signal-to-noise ratio.
		 */
		constexpr double RatedDecibels = 62.0;

		/**
		 * How many photons a pixel takes in at white there. An estimate: no maker gives it.
		 */
		constexpr double PhotonsAtWhite = 40000.0;

		/**
		 * The tone the shadows' noise is taken at, a share of white: two stops under a grey card.
		 */
		constexpr double ShadowTone = 0.045;

		/**
		 * The tone the middle tones' is taken at: a grey card.
		 */
		constexpr double MiddleTone = 0.18;

		/**
		 * The grain of an eye's Views, as a share of the tone it lies on.
		 */
		constexpr double EyeGrain = 0.006;
	}

	double Deviation(const double Tone, const double Iso)
	{
		const double Gain = Iso / RatedIso;
		const double Electronics = FMath::Pow(10.0, -RatedDecibels / 20.0) * Gain;

		// The two are independent, so they add by their squares; the light's own is the root of the photons counted,
		// of which a gain leaves so many fewer for the same tone.
		return FMath::Sqrt(FMath::Square(Electronics) + Tone * Gain / PhotonsAtWhite);
	}

	FPictureNoise At(const double Iso)
	{
		return FPictureNoise{.Shadows = Deviation(ShadowTone, Iso) / ShadowTone, .Midtones = Deviation(MiddleTone, Iso) / MiddleTone, .Highlights = Deviation(1.0, Iso)};
	}

	FPictureNoise OfAnEye()
	{
		return FPictureNoise{.Shadows = EyeGrain, .Midtones = EyeGrain, .Highlights = EyeGrain};
	}
}
