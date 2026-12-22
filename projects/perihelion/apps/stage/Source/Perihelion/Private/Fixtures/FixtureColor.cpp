#include "FixtureColor.h"

namespace Perihelion::FixtureColor
{
	namespace
	{
		/**
		 * Red's share of a colour's luminance (Rec. 709).
		 */
		constexpr double RedWeight = 0.2126;

		/**
		 * Green's share of a colour's luminance (Rec. 709).
		 */
		constexpr double GreenWeight = 0.7152;

		/**
		 * Blue's share of a colour's luminance (Rec. 709).
		 */
		constexpr double BlueWeight = 0.0722;

		/**
		 * The share of its band a flag passes at a setting: all of it out, its leak fully in.
		 */
		float FlagPass(const double Flag, const double Leak)
		{
			return static_cast<float>(1.0 - FMath::Clamp(Flag, 0.0, 1.0) * (1.0 - Leak));
		}

		/**
		 * What a colour wheel passes at a position in slots: its slot's filter, or between two slots a split of both by
		 * the share of each in the beam.
		 */
		FLinearColor WheelPass(const FFixturePersonality& Personality, const double Position)
		{
			const TPair<int32, double> Slots = WheelSlots(Personality, Position);

			return FMath::Lerp(SlotFilter(Personality, Slots.Key), SlotFilter(Personality, (Slots.Key + 1) % (Personality.ColorWheel.Num() + 1)), static_cast<float>(Slots.Value));
		}
	}

	FLinearColor SlotFilter(const FFixturePersonality& Personality, const int32 Slot)
	{
		return Slot == 0 ? FLinearColor::White : Personality.ColorWheel[Slot - 1].Transmission;
	}

	TPair<int32, double> WheelSlots(const FFixturePersonality& Personality, const double Position)
	{
		const int32 Slots = Personality.ColorWheel.Num() + 1;
		const double Turned = FMath::Fmod(Position, static_cast<double>(Slots));
		const double Wrapped = Turned < 0.0 ? Turned + Slots : Turned;

		return {FMath::FloorToInt32(Wrapped) % Slots, Wrapped - FMath::FloorToDouble(Wrapped)};
	}

	FLinearColor TransmissionOf(const FFilters& Filters, const FFixturePersonality& Personality)
	{
		const FLinearColor Flags(FlagPass(Filters.Cyan, Personality.FlagLeak), FlagPass(Filters.Magenta, Personality.FlagLeak), FlagPass(Filters.Yellow, Personality.FlagLeak));
		const FLinearColor Correction = FMath::Lerp(FLinearColor::White, Personality.WarmestTransmission, static_cast<float>(FMath::Clamp(Filters.Cto, 0.0, 1.0)));
		const FLinearColor Passed = Flags * Correction * WheelPass(Personality, Filters.ColorWheel);

		return FLinearColor(Passed.R, Passed.G, Passed.B, 1.0f);
	}

	double OutputOf(const FFilters& Filters, const FFixturePersonality& Personality)
	{
		const FLinearColor Passed = TransmissionOf(Filters, Personality);

		return RedWeight * Passed.R + GreenWeight * Passed.G + BlueWeight * Passed.B;
	}

	FFilters FiltersFor(const FLinearColor& Color, const FFixturePersonality& Personality)
	{
		const double Brightest = FMath::Max3(Color.R, Color.G, Color.B);

		if (Brightest <= 0.0)
		{
			return {};
		}

		/**
		 * The flag that leaves a band at its share of the brightest one: `FlagPass` solved for the flag, as far in as
		 * it goes where the share is under the leak.
		 */
		const auto FlagFor = [&Personality, Brightest](const float Band) {
			return FMath::Clamp((1.0 - FMath::Max(Band, 0.0f) / Brightest) / (1.0 - Personality.FlagLeak), 0.0, 1.0);
		};

		return {.Cyan = FlagFor(Color.R), .Magenta = FlagFor(Color.G), .Yellow = FlagFor(Color.B)};
	}
}
