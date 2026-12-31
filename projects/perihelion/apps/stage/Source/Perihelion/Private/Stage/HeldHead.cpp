#include "Stage/HeldHead.h"

#include "Algo/AnyOf.h"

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
			ChannelOf<&FPerihelionFixtureParameters::Pan, &FFixtureState::Pan>(TEXT("Pan"), EMirrored::Pan),
			ChannelOf<&FPerihelionFixtureParameters::Tilt, &FFixtureState::Tilt>(TEXT("Tilt"), EMirrored::TiltSwing),
			ChannelOf<&FPerihelionFixtureParameters::MoveSpeed, &FFixtureState::MoveSpeed>(TEXT("MoveSpeed")),
			ChannelOf<&FPerihelionFixtureParameters::Dimmer, &FFixtureState::Dimmer, ERole::Light>(TEXT("Dimmer")),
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
		 * The places of the colour flags among them.
		 */
		constexpr auto FlagPlaces = PlacesOf<Channels, ERole::Flag>();

		/**
		 * The places of those among them that make its light.
		 */
		constexpr auto LightPlaces = PlacesOf<Channels, ERole::Light>();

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
		static_assert(UE_ARRAY_COUNT(Channels) == NumberCount, "Every channel of numbers has a place.");
		const TSharedPtr<const FPerihelionColorPhaser> ColorPhaser = MakeShared<const FPerihelionColorPhaser>(Command.Color.Phaser);
		const TSharedPtr<const FPerihelionCountPhaser> GoboPhaser = MakeShared<const FPerihelionCountPhaser>(Command.RotatingGobo.Phaser);

		for (const FSelectedPlace& Pick : Picked)
		{
			FHeldHead& Head = Held[Pick.Id];

			// The colour sets all three flags, so none programmed before it stands over it.
			if (Head.Color.Hold(Command.Color, ColorPhaser, Pick.Place))
			{
				for (const int32 Flag : FlagPlaces)
				{
					Head.Numbers[Flag].Reset();
				}
			}

			Head.RotatingGobo.Hold(Command.RotatingGobo, GoboPhaser, Pick.Place);
			Head.ShutterMode = Command.ShutterMode ? Command.ShutterMode : Head.ShutterMode;
			Head.Prism = Command.Prism ? Command.Prism : Head.Prism;
		}

		for (int32 Place = 0; Place < NumberCount; ++Place)
		{
			const FPerihelionNumbers* const Asked = Channels[Place].AskedIn(Command);

			if (!Asked)
			{
				continue;
			}

			const FNumberCommand Numbers(*Asked);

			for (const FSelectedPlace& Pick : Picked)
			{
				Held[Pick.Id].Numbers[Place].Hold(Numbers, Pick.Place, TurnsOf(Channels[Place].Mirrored, Selection, Pick.Place.bIsMirrored));
			}
		}
	}

	void FHeldHead::KeepGobo(const int32 Shown)
	{
		const bool bIsLightHeld = ShutterMode || Algo::AnyOf(LightPlaces, [this](const int32 Place) {
			return Numbers[Place].IsHeld();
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

	bool FHeldHead::IsHeld() const
	{
		return Color.IsHeld() || RotatingGobo.IsHeld() || ShutterMode || Prism || Algo::AnyOf(Numbers, &FHeldNumber::IsHeld);
	}

	bool FHeldHead::DoesLightRun() const
	{
		return Algo::AnyOf(LightPlaces, [this](const int32 Place) {
			return Numbers[Place].IsRunning();
		});
	}

	void FHeldHead::RunLight(const FFixtureState& Under, const double Beat, FFixtureState& State) const
	{
		// NOLINTNEXTLINE(misc-const-correctness): `FieldIn` below takes a state it may write, which the check does not see through the pointer.
		FFixtureState Playback = Under;

		for (const int32 Place : LightPlaces)
		{
			if (Numbers[Place].IsRunning())
			{
				Channels[Place].FieldIn(State) = Numbers[Place].Over(Channels[Place].FieldIn(Playback), Beat, Ranges()[Place]);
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

		State.RotatingGobo = RotatingGobo.Over(State.RotatingGobo, Moment.Beat);
		State.ShutterMode = ShutterMode ? static_cast<EShutterMode>(*ShutterMode) : State.ShutterMode;
		State.Prism = Prism ? static_cast<EPrism>(*Prism) : State.Prism;

		for (int32 Place = 0; Place < NumberCount; ++Place)
		{
			if (Numbers[Place].IsHeld())
			{
				double& Field = Channels[Place].FieldIn(State);
				Field = Numbers[Place].Over(Field, Moment.Beat, Ranges()[Place]);
			}
		}
	}
}
