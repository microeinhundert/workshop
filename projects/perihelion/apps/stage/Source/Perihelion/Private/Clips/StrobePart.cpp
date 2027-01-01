#include "Clips/StrobePart.h"

#include "Stage/Mirrors.h"

namespace Perihelion
{
	FStrobeState FStrobePart::AtRest(const int32 /*Id*/)
	{
		return {};
	}

	bool FStrobePart::HasLight(const FStrobeState& Strobe)
	{
		return Strobe.Intensity > 0.0 || Strobe.Plates > 0.0;
	}

	bool FStrobePart::IsLighting(const FPerihelionStrobeParameters& Held)
	{
		return Held.Intensity.Get(0.0) > 0.0 || Held.Plates.Get(0.0) > 0.0;
	}

	void FStrobePart::BlendLight(const FStrobeState& From, const FStrobeState& To, const double Share, FStrobeState& Strobe)
	{
		Strobe.Intensity = FMath::Lerp(From.Intensity, To.Intensity, Share);
		Strobe.Plates = FMath::Lerp(From.Plates, To.Plates, Share);
	}

	FStrobeState FStrobePart::Blended(const FStrobeState& From, const FStrobeState& To, const double Share)
	{
		// The bindings only count the model's fields, so one added or
		// removed stops the build here until the blend follows.
		[[maybe_unused]] const auto& [Intensity, Plates, Color, Segments, Mode, Rate, FlashSeconds, TailSeconds, SpreadAlong, SpreadAcross, BeatSeconds, Density, SinceStart, Flashed] = To;

		FStrobeState Strobe = To;
		BlendLight(From, To, Share, Strobe);
		Strobe.Color = FMath::Lerp(From.Color, To.Color, static_cast<float>(Share));

		return Strobe;
	}

	void FStrobePart::LayOver(const FPerihelionStrobeParameters& Held, const FColorPresets& Colors, const FClipReading& Reading, FStrobeState& Strobe)
	{
		Mirrors::LayOver(Held, Colors, *Reading.Palette, Strobe);
		Strobe.Intensity *= Held.Intensity ? Reading.Gain : 1.0;
		Strobe.Plates *= Held.Plates ? Reading.Gain : 1.0;
		// The beats a flash crosses the field in are those of whoever spreads it.
		Strobe.BeatSeconds = Held.SpreadAlong || Held.SpreadAcross ? Reading.BeatSeconds : Strobe.BeatSeconds;
		// The flashes are those of whoever gives the mode, as in a command (**clip-clock**).
		Strobe.SinceStart = Held.Mode ? Reading.SinceStart : Strobe.SinceStart;
	}
}
