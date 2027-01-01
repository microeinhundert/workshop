#include "Stage/HeldLaser.h"

#include "Algo/AnyOf.h"

#include "Stage/NumberChannel.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * What a channel of numbers is to a projector.
		 */
		enum class ERole : uint8
		{
			/**
			 * One that is held and laid over alone.
			 */
			Other,

			/**
			 * Its light.
			 */
			Level,
		};

		/**
		 * A channel of numbers of a projector.
		 */
		using FChannel = TNumberChannel<FPerihelionLaserParameters, FLaserState, ERole>;

		/**
		 * The channel of a field of the parameters and the state's of the same name.
		 */
		template <FPerihelionNumbers FPerihelionLaserParameters::* Asked, double FLaserState::* Field, ERole Role = ERole::Other> constexpr FChannel ChannelOf(const TCHAR* const Path, const EMirrored Mirrored = EMirrored::Never)
		{
			return {
				.Path = Path,
				.AskedIn = [](const FPerihelionLaserParameters& Parameters) -> const FPerihelionNumbers* {
				return &(Parameters.*Asked);
			},
				.FieldIn = [](FLaserState& State) -> double& {
				return State.*Field;
			},
				.Mirrored = Mirrored,
				.Role = Role,
			};
		}

		/**
		 * The channels of numbers.
		 */
		constexpr FChannel Channels[] = {
			ChannelOf<&FPerihelionLaserParameters::Pan, &FLaserState::Pan>(TEXT("Pan"), EMirrored::Pan),
			ChannelOf<&FPerihelionLaserParameters::Tilt, &FLaserState::Tilt>(TEXT("Tilt"), EMirrored::Tilt),
			ChannelOf<&FPerihelionLaserParameters::Width, &FLaserState::Width>(TEXT("Width")),
			ChannelOf<&FPerihelionLaserParameters::Height, &FLaserState::Height>(TEXT("Height")),
			ChannelOf<&FPerihelionLaserParameters::Roll, &FLaserState::Roll>(TEXT("Roll")),
			ChannelOf<&FPerihelionLaserParameters::Fill, &FLaserState::Fill>(TEXT("Fill")),
			ChannelOf<&FPerihelionLaserParameters::Phase, &FLaserState::Phase>(TEXT("Phase")),
			ChannelOf<&FPerihelionLaserParameters::Level, &FLaserState::Level, ERole::Level>(TEXT("Level")),
		};

		/**
		 * The level's place among them.
		 */
		constexpr int32 LevelPlace = PlaceOf<Channels, ERole::Level>();

		/**
		 * The range each is kept in, in the same order.
		 */
		const TArray<TOptional<CommandRanges::FRange>>& Ranges()
		{
			static const TArray<TOptional<CommandRanges::FRange>> Ranges = [] {
				TArray<TOptional<CommandRanges::FRange>> Read;

				for (const FChannel& Channel : Channels)
				{
					Read.Add(RangeOfValues(TEXT("SetLasers.Command.Lasers[].Parameters"), Channel.Path));
				}

				return Read;
			}();

			return Ranges;
		}
	}

	void FHeldLaser::Hold(const TArrayView<FHeldLaser> Held, const FPerihelionLaserParameters& Command, const FPerihelionSelection& Selection, const TConstArrayView<FSelectedPlace> Picked)
	{
		static_assert(UE_ARRAY_COUNT(Channels) == NumberCount, "Every channel of numbers has a place.");
		const TSharedPtr<const FPerihelionColorPhaser> ColorPhaser = MakeShared<const FPerihelionColorPhaser>(Command.Color.Phaser);
		const TSharedPtr<const FPerihelionCountPhaser> BeamsPhaser = MakeShared<const FPerihelionCountPhaser>(Command.Beams.Phaser);

		for (const FSelectedPlace& Pick : Picked)
		{
			FHeldLaser& Laser = Held[Pick.Id];
			Laser.Color.Hold(Command.Color, ColorPhaser, Pick.Place);
			Laser.Beams.Hold(Command.Beams, BeamsPhaser, Pick.Place);
			Laser.Pattern = Command.Pattern ? Command.Pattern : Laser.Pattern;
		}

		for (int32 Place = 0; Place < NumberCount; ++Place)
		{
			const FNumberCommand Numbers(*Channels[Place].AskedIn(Command));

			for (const FSelectedPlace& Pick : Picked)
			{
				Held[Pick.Id].Numbers[Place].Hold(Numbers, Pick.Place, TurnsOf(Channels[Place].Mirrored, Selection, Pick.Place.bIsMirrored));
			}
		}
	}

	void FHeldLaser::Harden(FHardenedPhasers& Phasers)
	{
		Color.Harden(Phasers);
	}

	bool FHeldLaser::IsHeld() const
	{
		return Color.IsHeld() || Beams.IsHeld() || Pattern || Algo::AnyOf(Numbers, &FHeldNumber::IsHeld);
	}

	bool FHeldLaser::HoldsLevel() const
	{
		return Numbers[LevelPlace].IsHeld();
	}

	bool FHeldLaser::IsLighting() const
	{
		return HoldsLevel() && !Numbers[LevelPlace].StandsAt(0.0);
	}

	void FHeldLaser::LayOver(const FDeskMoment& Moment, FLaserState& State) const
	{
		// The bindings only count the model's fields, so one added
		// or removed stops the build here until the table follows.
		[[maybe_unused]] const auto& [PatternField, BeamsField, Pan, Tilt, Width, Height, Roll, Fill, Phase, ColorField, Level] = State;
		State.Color = Color.At(Moment).Get(State.Color);
		State.Beams = Beams.Over(State.Beams, Moment.Clock);
		State.Pattern = Pattern ? static_cast<ELaserPattern>(*Pattern) : State.Pattern;

		for (int32 Place = 0; Place < NumberCount; ++Place)
		{
			if (Numbers[Place].IsHeld())
			{
				double& Field = Channels[Place].FieldIn(State);
				Field = Numbers[Place].Over(Field, Moment.Clock, Ranges()[Place]);
			}
		}
	}
}
