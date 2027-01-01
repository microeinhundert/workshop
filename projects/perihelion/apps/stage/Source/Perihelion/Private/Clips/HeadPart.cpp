#include "Clips/HeadPart.h"

#include "Stage/DeskMoment.h"

namespace Perihelion
{
	FFixtureState FHeadPart::AtRest(const int32 /*Id*/)
	{
		return {};
	}

	bool FHeadPart::HasLight(const FFixtureState& Head)
	{
		return Head.Dimmer * Head.Shutter > 0.0;
	}

	bool FHeadPart::IsLighting(const FHeldHead& Held)
	{
		return Held.IsLighting();
	}

	void FHeadPart::BlendLight(const FFixtureState& From, const FFixtureState& To, const double Share, FFixtureState& Head)
	{
		Head.Dimmer = FMath::Lerp(From.Dimmer, To.Dimmer, Share);
		Head.Shutter = FMath::Lerp(From.Shutter, To.Shutter, Share);
	}

	FFixtureState FHeadPart::Blended(const FFixtureState& From, const FFixtureState& To, const double Share)
	{
		// The bindings only count the model's fields, so one added or removed stops the build here until the blend
		// follows; the last three are what the head's mechanics and the desk report, which no Clip sets.
		[[maybe_unused]] const auto& [Pan, Tilt, MoveSpeed, Dimmer, Shutter, ShutterMode, StrobeRate, Cyan, Magenta, Yellow, Cto, ColorWheel, Zoom, FocusDistance, Iris, LightFrost, HeavyFrost, RotatingGobo, RotatingGoboAngle, RotatingGoboSpeed, StaticGobo,
			StaticGoboSpeed, AnimationWheel, AnimationWheelSpeed, Prism, PrismAngle, PrismSpeed, Framing, FramingRotation, AnimationWheelAngle, PrismInsertion, Flashed] = To;

		static constexpr double FFixtureState::* Blending[] = {
			&FFixtureState::Pan,
			&FFixtureState::Tilt,
			&FFixtureState::Cyan,
			&FFixtureState::Magenta,
			&FFixtureState::Yellow,
			&FFixtureState::Cto,
			&FFixtureState::Zoom,
			&FFixtureState::FocusDistance,
			&FFixtureState::Iris,
			&FFixtureState::LightFrost,
			&FFixtureState::HeavyFrost,
			&FFixtureState::RotatingGoboAngle,
			&FFixtureState::PrismAngle,
			&FFixtureState::FramingRotation,
		};

		FFixtureState Head = To;
		BlendLight(From, To, Share, Head);

		for (double FFixtureState::* const Field : Blending)
		{
			Head.*Field = FMath::Lerp(From.*Field, To.*Field, Share);
		}

		for (int32 Blade = 0; Blade < Head.Framing.Num(); ++Blade)
		{
			Head.Framing[Blade].Insertion = FMath::Lerp(From.Framing[Blade].Insertion, To.Framing[Blade].Insertion, Share);
			Head.Framing[Blade].Angle = FMath::Lerp(From.Framing[Blade].Angle, To.Framing[Blade].Angle, Share);
		}

		return Head;
	}

	void FHeadPart::LayOver(const FHeldHead& Held, const FColorPresets& Colors, const FClipReading& Reading, FFixtureState& Head)
	{
		Held.LayOver({.Presets = Colors, .Palette = *Reading.Palette, .Clock = Reading.Clock}, Head);
		Head.Dimmer *= Held.HoldsDimmer() ? Reading.Gain : 1.0;
	}

	void FHeadPart::WaitAt(const FFixtureState& Mark, FFixtureState& Head)
	{
		Head.Pan = Mark.Pan;
		Head.Tilt = Mark.Tilt;
	}
}
