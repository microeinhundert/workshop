#include "Stage/HeldHead.h"

#include "Algo/AnyOf.h"
#include "Algo/Find.h"
#include "Algo/IndexOf.h"

#include "FixtureColor.h"
#include "FixturePersonality.h"
#include "Stage/NumberChannel.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * What a channel is to its head.
		 */
		enum class ERole : uint8
		{
			/**
			 * One that is held and laid over alone.
			 */
			Other,

			/**
			 * A colour flag, which a colour sets.
			 */
			Flag,

			/**
			 * One that makes its light.
			 */
			Light,

			/**
			 * The dimmer, which makes its light too.
			 */
			Dimmer,

			/**
			 * One that points it.
			 */
			Pointing,
		};

		/**
		 * A channel of numbers of a head.
		 */
		using FChannel = TNumberChannel<FPerihelionFixtureParameters, FFixtureState, ERole>;

		/**
		 * The channel of a field of the parameters and the state's of the same name.
		 */
		template <FPerihelionNumbers FPerihelionFixtureParameters::* Asked, double FFixtureState::* Field, ERole Role = ERole::Other> constexpr FChannel ChannelOf(const TCHAR* const Path, const EMirrored Mirrored = EMirrored::Never)
		{
			return {
				.Path = Path,
				.AskedIn = [](const FPerihelionFixtureParameters& Parameters) -> const FPerihelionNumbers* {
				return &(Parameters.*Asked);
			},
				.FieldIn = [](FFixtureState& State) -> double& {
				return State.*Field;
			},
				.Mirrored = Mirrored,
				.Role = Role,
			};
		}

		/**
		 * The channel of a field of one framing blade, which a command that lists fewer blades does not reach.
		 */
		template <int32 Blade, FPerihelionNumbers FPerihelionFramingBlade::* Asked, double FFramingBlade::* Field> constexpr FChannel BladeOf(const TCHAR* const Path)
		{
			return {
				.Path = Path,
				.AskedIn = [](const FPerihelionFixtureParameters& Parameters) -> const FPerihelionNumbers* {
				return Parameters.Framing.IsValidIndex(Blade) ? &(Parameters.Framing[Blade].*Asked) : nullptr;
			},
				.FieldIn = [](FFixtureState& State) -> double& {
				return State.Framing[Blade].*Field;
			},
			};
		}

		/**
		 * The channels of numbers.
		 */
		constexpr FChannel Channels[] = {
			ChannelOf<&FPerihelionFixtureParameters::Pan, &FFixtureState::Pan, ERole::Pointing>(TEXT("Pan"), EMirrored::Pan),
			ChannelOf<&FPerihelionFixtureParameters::Tilt, &FFixtureState::Tilt, ERole::Pointing>(TEXT("Tilt"), EMirrored::TiltSwing),
			ChannelOf<&FPerihelionFixtureParameters::MoveSpeed, &FFixtureState::MoveSpeed>(TEXT("MoveSpeed")),
			ChannelOf<&FPerihelionFixtureParameters::Dimmer, &FFixtureState::Dimmer, ERole::Dimmer>(TEXT("Dimmer")),
			ChannelOf<&FPerihelionFixtureParameters::Shutter, &FFixtureState::Shutter, ERole::Light>(TEXT("Shutter")),
			ChannelOf<&FPerihelionFixtureParameters::StrobeRate, &FFixtureState::StrobeRate, ERole::Light>(TEXT("StrobeRate")),
			ChannelOf<&FPerihelionFixtureParameters::Cyan, &FFixtureState::Cyan, ERole::Flag>(TEXT("Cyan")),
			ChannelOf<&FPerihelionFixtureParameters::Magenta, &FFixtureState::Magenta, ERole::Flag>(TEXT("Magenta")),
			ChannelOf<&FPerihelionFixtureParameters::Yellow, &FFixtureState::Yellow, ERole::Flag>(TEXT("Yellow")),
			ChannelOf<&FPerihelionFixtureParameters::Cto, &FFixtureState::Cto>(TEXT("Cto")),
			ChannelOf<&FPerihelionFixtureParameters::ColorWheel, &FFixtureState::ColorWheel>(TEXT("ColorWheel")),
			ChannelOf<&FPerihelionFixtureParameters::Zoom, &FFixtureState::Zoom>(TEXT("Zoom")),
			ChannelOf<&FPerihelionFixtureParameters::FocusDistance, &FFixtureState::FocusDistance>(TEXT("FocusDistance")),
			ChannelOf<&FPerihelionFixtureParameters::Iris, &FFixtureState::Iris>(TEXT("Iris")),
			ChannelOf<&FPerihelionFixtureParameters::LightFrost, &FFixtureState::LightFrost>(TEXT("LightFrost")),
			ChannelOf<&FPerihelionFixtureParameters::HeavyFrost, &FFixtureState::HeavyFrost>(TEXT("HeavyFrost")),
			ChannelOf<&FPerihelionFixtureParameters::RotatingGoboAngle, &FFixtureState::RotatingGoboAngle>(TEXT("RotatingGoboAngle")),
			ChannelOf<&FPerihelionFixtureParameters::RotatingGoboSpeed, &FFixtureState::RotatingGoboSpeed>(TEXT("RotatingGoboSpeed")),
			ChannelOf<&FPerihelionFixtureParameters::StaticGobo, &FFixtureState::StaticGobo>(TEXT("StaticGobo")),
			ChannelOf<&FPerihelionFixtureParameters::StaticGoboSpeed, &FFixtureState::StaticGoboSpeed>(TEXT("StaticGoboSpeed")),
			ChannelOf<&FPerihelionFixtureParameters::AnimationWheel, &FFixtureState::AnimationWheel>(TEXT("AnimationWheel")),
			ChannelOf<&FPerihelionFixtureParameters::AnimationWheelSpeed, &FFixtureState::AnimationWheelSpeed>(TEXT("AnimationWheelSpeed")),
			ChannelOf<&FPerihelionFixtureParameters::PrismAngle, &FFixtureState::PrismAngle>(TEXT("PrismAngle")),
			ChannelOf<&FPerihelionFixtureParameters::PrismSpeed, &FFixtureState::PrismSpeed>(TEXT("PrismSpeed")),
			ChannelOf<&FPerihelionFixtureParameters::FramingRotation, &FFixtureState::FramingRotation>(TEXT("FramingRotation")),
			BladeOf<0, &FPerihelionFramingBlade::Insertion, &FFramingBlade::Insertion>(TEXT("Framing[].Insertion")),
			BladeOf<0, &FPerihelionFramingBlade::Angle, &FFramingBlade::Angle>(TEXT("Framing[].Angle")),
			BladeOf<1, &FPerihelionFramingBlade::Insertion, &FFramingBlade::Insertion>(TEXT("Framing[].Insertion")),
			BladeOf<1, &FPerihelionFramingBlade::Angle, &FFramingBlade::Angle>(TEXT("Framing[].Angle")),
			BladeOf<2, &FPerihelionFramingBlade::Insertion, &FFramingBlade::Insertion>(TEXT("Framing[].Insertion")),
			BladeOf<2, &FPerihelionFramingBlade::Angle, &FFramingBlade::Angle>(TEXT("Framing[].Angle")),
			BladeOf<3, &FPerihelionFramingBlade::Insertion, &FFramingBlade::Insertion>(TEXT("Framing[].Insertion")),
			BladeOf<3, &FPerihelionFramingBlade::Angle, &FFramingBlade::Angle>(TEXT("Framing[].Angle")),
		};

		/**
		 * The places of those among them that make its light.
		 */
		constexpr auto LightPlaces = PlacesOf<Channels, ERole::Light, ERole::Dimmer>();

		/**
		 * The dimmer's place among them.
		 */
		constexpr int32 DimmerPlace = PlaceOf<Channels, ERole::Dimmer>();

		/**
		 * The range each is kept in, in the same order.
		 */
		const TArray<TOptional<CommandRanges::FRange>>& Ranges()
		{
			static const TArray<TOptional<CommandRanges::FRange>> Ranges = [] {
				TArray<TOptional<CommandRanges::FRange>> Read;

				for (const FChannel& Channel : Channels)
				{
					Read.Add(RangeOfValues(TEXT("SetFixtures.Command.Fixtures[].Parameters"), Channel.Path));
				}

				return Read;
			}();

			return Ranges;
		}
	}

	void FHeldHead::Hold(const TArrayView<FHeldHead> Held, const FPerihelionFixtureParameters& Command, const FPerihelionSelection& Selection, const TConstArrayView<FSelectedPlace> Picked)
	{
		const TSharedPtr<const FPerihelionColorPhaser> ColorPhaser = MakeShared<const FPerihelionColorPhaser>(Command.Color.Phaser);
		const TSharedPtr<const FPerihelionCountPhaser> GoboPhaser = MakeShared<const FPerihelionCountPhaser>(Command.RotatingGobo.Phaser);

		for (const FSelectedPlace& Pick : Picked)
		{
			FHeldHead& Head = Held[Pick.Id];

			// The colour sets all three flags, so none programmed before it stands over it.
			if (Head.Color.Hold(Command.Color, ColorPhaser, Pick.Place))
			{
				Head.Numbers.RemoveAll([](const FPlacedNumber& Placed) {
					return Channels[Placed.Place].Role == ERole::Flag;
				});
			}

			Head.RotatingGobo.Hold(Command.RotatingGobo, GoboPhaser, Pick.Place);
			Head.ShutterMode = Command.ShutterMode ? Command.ShutterMode : Head.ShutterMode;
			Head.Prism = Command.Prism ? Command.Prism : Head.Prism;
		}

		for (int32 Place = 0; Place < static_cast<int32>(UE_ARRAY_COUNT(Channels)); ++Place)
		{
			const FPerihelionNumbers* const Asked = Channels[Place].AskedIn(Command);
			const FNumberCommand Set = Asked ? FNumberCommand(*Asked) : FNumberCommand(FPerihelionNumbers());

			if (!Set.IsSet())
			{
				continue;
			}

			for (const FSelectedPlace& Pick : Picked)
			{
				TArray<FPlacedNumber>& Numbers = Held[Pick.Id].Numbers;
				const int32 Before = Algo::IndexOfBy(Numbers, Place, &FPlacedNumber::Place);
				FPlacedNumber& Placed = Before == INDEX_NONE ? Numbers.Add_GetRef({.Place = Place}) : Numbers[Before];
				Placed.Number.Hold(Set, Pick.Place, TurnsOf(Channels[Place].Mirrored, Selection, Pick.Place.bIsMirrored));
			}
		}
	}

	void FHeldHead::KeepGobo(const int32 Shown)
	{
		const bool bIsLightHeld = ShutterMode || Algo::AnyOf(LightPlaces, [this](const int32 Place) {
			return NumberAt(Place) != nullptr;
		});

		if (bIsLightHeld && !KeptGobo)
		{
			KeptGobo = Shown;
		}
	}

	TOptional<int32> FHeldHead::WaitingGobo() const
	{
		return RotatingGobo.IsHeld() ? TOptional<int32>() : KeptGobo;
	}

	void FHeldHead::Harden(FHardenedPhasers& Phasers)
	{
		Color.Harden(Phasers);
	}

	void FHeldHead::PointLike(const FHeldHead& Other)
	{
		for (const FPlacedNumber& Theirs : Other.Numbers)
		{
			if (Channels[Theirs.Place].Role == ERole::Pointing)
			{
				Numbers.RemoveAll([&Theirs](const FPlacedNumber& Own) {
					return Own.Place == Theirs.Place;
				});
				Numbers.Add(Theirs);
			}
		}
	}

	bool FHeldHead::IsHeld() const
	{
		return Color.IsHeld() || RotatingGobo.IsHeld() || ShutterMode || Prism || !Numbers.IsEmpty();
	}

	bool FHeldHead::HoldsDimmer() const
	{
		return NumberAt(DimmerPlace) != nullptr;
	}

	bool FHeldHead::IsLighting() const
	{
		const FHeldNumber* const Dimmer = NumberAt(DimmerPlace);

		return Dimmer != nullptr && !Dimmer->StandsAt(0.0);
	}

	bool FHeldHead::DoesLightRun() const
	{
		return Algo::AnyOf(LightPlaces, [this](const int32 Place) {
			const FHeldNumber* const Number = NumberAt(Place);

			return Number && Number->IsRunning();
		});
	}

	void FHeldHead::RunLight(const FFixtureState& Under, const double Beat, FFixtureState& State) const
	{
		// NOLINTNEXTLINE(misc-const-correctness): `FieldIn` below takes a state it may write, which the check does not see through the pointer.
		FFixtureState Playback = Under;

		for (const int32 Place : LightPlaces)
		{
			const FHeldNumber* const Number = NumberAt(Place);

			if (Number && Number->IsRunning())
			{
				Channels[Place].FieldIn(State) = Number->Over(Channels[Place].FieldIn(Playback), {.Beat = Beat}, Ranges()[Place]);
			}
		}
	}

	void FHeldHead::LayOver(const FDeskMoment& Moment, FFixtureState& State) const
	{
		// The bindings only count the model's fields, so one added or removed stops the build here until the table
		// follows; the last three are what the head's mechanics and the desk report, which no command sets.
		[[maybe_unused]] const auto& [Pan, Tilt, MoveSpeed, Dimmer, Shutter, ShutterModeField, StrobeRate, Cyan, Magenta, Yellow, Cto, ColorWheel, Zoom, FocusDistance, Iris, LightFrost, HeavyFrost, RotatingGoboField, RotatingGoboAngle, RotatingGoboSpeed,
			StaticGobo, StaticGoboSpeed, AnimationWheel, AnimationWheelSpeed, PrismField, PrismAngle, PrismSpeed, Framing, FramingRotation, AnimationWheelAngle, PrismInsertion, Flashed] = State;

		if (const TOptional<FLinearColor> Shown = Color.At(Moment))
		{
			const FixtureColor::FFilters Flags = FixtureColor::FiltersFor(*Shown, Personalities::Profile);
			State.Cyan = Flags.Cyan;
			State.Magenta = Flags.Magenta;
			State.Yellow = Flags.Yellow;
		}

		State.RotatingGobo = RotatingGobo.Over(State.RotatingGobo, Moment.Clock);
		State.ShutterMode = ShutterMode ? static_cast<EShutterMode>(*ShutterMode) : State.ShutterMode;
		State.Prism = Prism ? static_cast<EPrism>(*Prism) : State.Prism;

		for (const FPlacedNumber& Placed : Numbers)
		{
			double& Field = Channels[Placed.Place].FieldIn(State);
			Field = Placed.Number.Over(Field, Moment.Clock, Ranges()[Placed.Place]);
		}
	}

	const FHeldNumber* FHeldHead::NumberAt(const int32 Place) const
	{
		const FPlacedNumber* const Placed = Algo::FindBy(Numbers, Place, &FPlacedNumber::Place);

		return Placed ? &Placed->Number : nullptr;
	}
}
