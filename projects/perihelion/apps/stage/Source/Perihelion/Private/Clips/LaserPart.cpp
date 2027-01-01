#include "Clips/LaserPart.h"

#include "Stage/DeskMoment.h"

namespace Perihelion
{
	FLaserState FLaserPart::AtRest(const int32 /*Id*/)
	{
		return {};
	}

	bool FLaserPart::HasLight(const FLaserState& Laser)
	{
		return Laser.Level > 0.0;
	}

	bool FLaserPart::IsLighting(const FHeldLaser& Held)
	{
		return Held.IsLighting();
	}

	void FLaserPart::BlendLight(const FLaserState& From, const FLaserState& To, const double Share, FLaserState& Laser)
	{
		Laser.Level = FMath::Lerp(From.Level, To.Level, Share);
	}

	FLaserState FLaserPart::Blended(const FLaserState& From, const FLaserState& To, const double Share)
	{
		// The bindings only count the model's fields, so one added or
		// removed stops the build here until the blend follows.
		[[maybe_unused]] const auto& [Pattern, Beams, Pan, Tilt, Width, Height, Roll, Fill, Phase, Color, Level] = To;

		static constexpr double FLaserState::* Blending[] = {&FLaserState::Pan, &FLaserState::Tilt, &FLaserState::Width, &FLaserState::Height, &FLaserState::Roll, &FLaserState::Fill, &FLaserState::Phase};

		FLaserState Laser = To;
		BlendLight(From, To, Share, Laser);
		Laser.Color = FMath::Lerp(From.Color, To.Color, static_cast<float>(Share));

		for (double FLaserState::* const Field : Blending)
		{
			Laser.*Field = FMath::Lerp(From.*Field, To.*Field, Share);
		}

		return Laser;
	}

	void FLaserPart::LayOver(const FHeldLaser& Held, const FColorPresets& Colors, const FClipReading& Reading, FLaserState& Laser)
	{
		Held.LayOver({.Presets = Colors, .Palette = *Reading.Palette, .Clock = Reading.Clock}, Laser);
		Laser.Level *= Held.HoldsLevel() ? Reading.Gain : 1.0;
	}
}
