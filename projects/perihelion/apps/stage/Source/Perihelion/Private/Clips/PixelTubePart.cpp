#include "Clips/PixelTubePart.h"

#include "Stage/Mirrors.h"

namespace Perihelion
{
	FPixelTubeState FPixelTubePart::AtRest(const int32 /*Id*/)
	{
		return {};
	}

	bool FPixelTubePart::HasLight(const FPixelTubeState& Tube)
	{
		return Tube.Level > 0.0;
	}

	bool FPixelTubePart::IsLighting(const FPerihelionPixelLineParameters& Held)
	{
		return Held.Level.Get(0.0) > 0.0;
	}

	void FPixelTubePart::BlendLight(const FPixelTubeState& From, const FPixelTubeState& To, const double Share, FPixelTubeState& Tube)
	{
		Tube.Level = FMath::Lerp(From.Level, To.Level, Share);
	}

	FPixelTubeState FPixelTubePart::Blended(const FPixelTubeState& From, const FPixelTubeState& To, const double Share)
	{
		// The bindings only count the model's fields, so one added or
		// removed stops the build here until the blend follows.
		[[maybe_unused]] const auto& [Level, Color, SecondColor, Source, Length, Spacing, Speed, Tail, SinceStart, Passed] = To;

		FPixelTubeState Tube = To;
		BlendLight(From, To, Share, Tube);
		Tube.Color = FMath::Lerp(From.Color, To.Color, static_cast<float>(Share));
		Tube.SecondColor = FMath::Lerp(From.SecondColor, To.SecondColor, static_cast<float>(Share));

		return Tube;
	}

	void FPixelTubePart::LayOver(const FPerihelionPixelLineParameters& Held, const FColorPresets& Colors, const FClipReading& Reading, FPixelTubeState& Tube)
	{
		Mirrors::LayOver(Held, Colors, *Reading.Palette, Tube);
		Tube.Level *= Held.Level ? Reading.Gain : 1.0;
		// What travels is that of whoever gives the source, as in a command (**clip-clock**).
		Tube.SinceStart = Held.Source ? Reading.SinceStart : Tube.SinceStart;
	}
}
