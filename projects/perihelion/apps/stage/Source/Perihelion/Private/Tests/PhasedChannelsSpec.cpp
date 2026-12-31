#include "Misc/AutomationTest.h"

#include "UObject/UnrealType.h"

#include "PerihelionScreenEffectKind.h"
#include "Stage/CommandRanges.h"
#include "Stage/Desk.h"
#include "Stage/HeldScreenEffect.h"
#include "Stage/HeldScreenLayer.h"
#include "Stage/ScreenEffects.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Every channel that takes a phaser, of the heads, the lasers, the screens' layers and their effects: it goes where its
 * steps go, and nothing a phaser and a swing ask takes it past its range.
 */
BEGIN_DEFINE_SPEC(FPhasedChannelsSpec, "Perihelion.PhasedChannels", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * One channel: where a command programs it and where the state of what it belongs to shows it.
 */
template <typename StateType> struct TChannel
{
	/**
	 * Its name in a message.
	 */
	FString Name;

	/**
	 * The lowest and the highest value its steps go between.
	 */
	Perihelion::CommandRanges::FRange Ends;

	/**
	 * Whether these are its range, and not two values of a channel that any number suits.
	 */
	bool bIsRanged = true;

	/**
	 * Its numbers in the command; none for a channel of whole numbers.
	 */
	FPerihelionNumbers* Numbers = nullptr;

	/**
	 * Its whole numbers in the command; none for a channel of numbers.
	 */
	FPerihelionCounts* Counts = nullptr;

	/**
	 * Its value in the state.
	 */
	TFunction<double(const StateType&)> Shown;
};

/**
 * How long a pass of the phasers takes, beats.
 */
static constexpr double PassBeats = 2.0;

/**
 * How long one of the swings takes, beats: with the phaser's it meets every step of the other within three passes.
 */
static constexpr double SwingBeats = 3.0;

/**
 * A step of a phaser.
 */
static FPerihelionNumberStep Step(const double Value, const double Transition)
{
	FPerihelionNumberStep Step;
	Step.Value = Value;
	Step.Transition = Transition;

	return Step;
}

/**
 * Has a channel snap from its lowest value to its highest and back.
 */
template <typename StateType> static void Snap(const TChannel<StateType>& Channel)
{
	if (Channel.Numbers)
	{
		Channel.Numbers->Phaser.Beats = PassBeats;
		Channel.Numbers->Phaser.Steps = {Step(Channel.Ends.Lowest, 0.0), Step(Channel.Ends.Highest, 0.0)};

		return;
	}

	Channel.Counts->Phaser.Beats = PassBeats;
	Channel.Counts->Phaser.Steps.SetNum(2);
	Channel.Counts->Phaser.Steps[0].Value = static_cast<int32>(Channel.Ends.Lowest);
	Channel.Counts->Phaser.Steps[1].Value = static_cast<int32>(Channel.Ends.Highest);
}

/**
 * Lays the widest swing a command may give over a channel of numbers.
 */
template <typename StateType> static void Swing(const TChannel<StateType>& Channel)
{
	if (Channel.Numbers)
	{
		const double Width = Channel.Ends.Highest - Channel.Ends.Lowest;
		Channel.Numbers->Swing.Beats = SwingBeats;
		Channel.Numbers->Swing.Steps = {Step(-Width, 0.5), Step(Width, 0.5)};
	}
}

/**
 * Tests that every channel shows its first step in the first half of a pass and its second in the second.
 */
template <typename StateType> void TestFollowed(const TConstArrayView<TChannel<StateType>> Channels, const TFunctionRef<StateType(double Beat)>& At)
{
	const StateType First = At(0.0);
	const StateType Second = At(PassBeats / 2.0);

	for (const TChannel<StateType>& Channel : Channels)
	{
		TestEqual(Channel.Name + TEXT(" at its first step"), Channel.Shown(First), Channel.Ends.Lowest, 1e-9);
		TestEqual(Channel.Name + TEXT(" at its second"), Channel.Shown(Second), Channel.Ends.Highest, 1e-9);
	}
}

/**
 * Tests that every channel with a range stays in it at a state.
 */
template <typename StateType> void TestWithin(const TConstArrayView<TChannel<StateType>> Channels, const StateType& State, const double Beat)
{
	constexpr double Rounding = 1e-6;

	for (const TChannel<StateType>& Channel : Channels)
	{
		const double Value = Channel.Shown(State);

		if (Channel.bIsRanged && (Value < Channel.Ends.Lowest - Rounding || Value > Channel.Ends.Highest + Rounding))
		{
			AddError(FString::Printf(TEXT("%s is %g at beat %.2f, outside %g to %g"), *Channel.Name, Value, Beat, Channel.Ends.Lowest, Channel.Ends.Highest));
		}
	}
}

/**
 * Tests the same over as long as the phaser and the swing take to meet in every way.
 */
template <typename StateType> void TestKept(const TConstArrayView<TChannel<StateType>> Channels, const TFunctionRef<StateType(double Beat)>& At)
{
	for (const double Beat : {0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5})
	{
		TestWithin(Channels, At(Beat), Beat);
	}
}

/**
 * The range a field's values are declared with, 0 beside it left out; two values far apart where any number suits it.
 */
static TPair<Perihelion::CommandRanges::FRange, bool> EndsOf(const FString& Path)
{
	using namespace Perihelion::CommandRanges;

	const FDeclared* const Declared = Find(Path + TEXT(".Values[]"));
	check(Declared);

	if (const FRange* const Range = Declared->Bound.TryGet<FRange>())
	{
		return {*Range, true};
	}

	if (const FRangeOrOff* const OrOff = Declared->Bound.TryGet<FRangeOrOff>())
	{
		return {OrOff->Range, true};
	}

	return {FRange{-720.0, 720.0}, false};
}

/**
 * The channels of a kind that a struct of a command holds itself,
 * each by its field's name, which the state's is read by.
 */
template <typename StateType> static void Collect(TArray<TChannel<StateType>>& Channels, const FString& Path, const UStruct& Struct, void* const Parameters, const TMap<FString, TFunction<double(const StateType&)>>& Shown)
{
	for (TFieldIterator<FStructProperty> Field(&Struct); Field; ++Field)
	{
		const bool bIsNumbers = Field->Struct == FPerihelionNumbers::StaticStruct();

		if (!bIsNumbers && Field->Struct != FPerihelionCounts::StaticStruct())
		{
			continue;
		}

		TChannel<StateType>& Channel = Channels.AddDefaulted_GetRef();
		Channel.Name = Field->GetName();
		const TPair<Perihelion::CommandRanges::FRange, bool> Ends = EndsOf(Path + Channel.Name);
		Channel.Ends = Ends.Key;
		Channel.bIsRanged = Ends.Value;
		Channel.Numbers = bIsNumbers ? Field->ContainerPtrToValuePtr<FPerihelionNumbers>(Parameters) : nullptr;
		Channel.Counts = bIsNumbers ? nullptr : Field->ContainerPtrToValuePtr<FPerihelionCounts>(Parameters);
		// A field the command has and this Spec does not know stops here.
		Channel.Shown = Shown.FindChecked(Channel.Name);
	}
}

/**
 * The state's field of a frame's head or projector.
 */
template <typename PartType> static TFunction<double(const Perihelion::FShowFrame&)> Read(const PartType& (*Part)(const Perihelion::FShowFrame&), double PartType::* const Field)
{
	return [Part, Field](const Perihelion::FShowFrame& Frame) {
		return Part(Frame).*Field;
	};
}

/**
 * The head these cases program, which stands on the deck.
 */
static const Perihelion::FFixtureState& Head(const Perihelion::FShowFrame& Frame)
{
	return Frame.Fixtures[3];
}

/**
 * The projector they program.
 */
static const Perihelion::FLaserState& Projector(const Perihelion::FShowFrame& Frame)
{
	return Frame.Lasers[0];
}

/**
 * A head's entry and a projector's, with every channel of theirs.
 */
struct FRig
{
	/**
	 * The head's entry.
	 */
	FPerihelionFixture Fixture;

	/**
	 * The projector's.
	 */
	FPerihelionLaser Laser;

	/**
	 * Their channels, which write into the two.
	 */
	TArray<TChannel<Perihelion::FShowFrame>> Channels;

	/**
	 * Collects the channels.
	 */
	FRig()
	{
		using namespace Perihelion;

		Fixture.Id = 3;
		Fixture.Parameters.Framing.SetNum(4);
		const FString Heads = TEXT("SetFixtures.Command.Fixtures[].Parameters.");
		Collect<FShowFrame>(Channels, Heads, *FPerihelionFixtureParameters::StaticStruct(), &Fixture.Parameters,
			{
				{TEXT("Pan"), Read(&Head, &FFixtureState::Pan)},
				{TEXT("Tilt"), Read(&Head, &FFixtureState::Tilt)},
				{TEXT("MoveSpeed"), Read(&Head, &FFixtureState::MoveSpeed)},
				{TEXT("Dimmer"), Read(&Head, &FFixtureState::Dimmer)},
				{TEXT("Shutter"), Read(&Head, &FFixtureState::Shutter)},
				{TEXT("StrobeRate"), Read(&Head, &FFixtureState::StrobeRate)},
				{TEXT("Cyan"), Read(&Head, &FFixtureState::Cyan)},
				{TEXT("Magenta"), Read(&Head, &FFixtureState::Magenta)},
				{TEXT("Yellow"), Read(&Head, &FFixtureState::Yellow)},
				{TEXT("Cto"), Read(&Head, &FFixtureState::Cto)},
				{TEXT("ColorWheel"), Read(&Head, &FFixtureState::ColorWheel)},
				{TEXT("Zoom"), Read(&Head, &FFixtureState::Zoom)},
				{TEXT("FocusDistance"), Read(&Head, &FFixtureState::FocusDistance)},
				{TEXT("Iris"), Read(&Head, &FFixtureState::Iris)},
				{TEXT("LightFrost"), Read(&Head, &FFixtureState::LightFrost)},
				{TEXT("HeavyFrost"), Read(&Head, &FFixtureState::HeavyFrost)},
				{TEXT("RotatingGobo"),
					[](const FShowFrame& Frame) -> double {
			return Head(Frame).RotatingGobo;
		}},
				{TEXT("RotatingGoboAngle"), Read(&Head, &FFixtureState::RotatingGoboAngle)},
				{TEXT("RotatingGoboSpeed"), Read(&Head, &FFixtureState::RotatingGoboSpeed)},
				{TEXT("StaticGobo"), Read(&Head, &FFixtureState::StaticGobo)},
				{TEXT("StaticGoboSpeed"), Read(&Head, &FFixtureState::StaticGoboSpeed)},
				{TEXT("AnimationWheel"), Read(&Head, &FFixtureState::AnimationWheel)},
				{TEXT("AnimationWheelSpeed"), Read(&Head, &FFixtureState::AnimationWheelSpeed)},
				{TEXT("PrismAngle"), Read(&Head, &FFixtureState::PrismAngle)},
				{TEXT("PrismSpeed"), Read(&Head, &FFixtureState::PrismSpeed)},
				{TEXT("FramingRotation"), Read(&Head, &FFixtureState::FramingRotation)},
			});

		for (int32 Blade = 0; Blade < 4; ++Blade)
		{
			Collect<FShowFrame>(Channels, Heads + TEXT("Framing[]."), *FPerihelionFramingBlade::StaticStruct(), &Fixture.Parameters.Framing[Blade],
				{
					{TEXT("Insertion"),
						[Blade](const FShowFrame& Frame) {
				return Head(Frame).Framing[Blade].Insertion;
			}},
					{TEXT("Angle"),
						[Blade](const FShowFrame& Frame) {
				return Head(Frame).Framing[Blade].Angle;
			}},
				});
		}

		Collect<FShowFrame>(Channels, TEXT("SetLasers.Command.Lasers[].Parameters."), *FPerihelionLaserParameters::StaticStruct(), &Laser.Parameters,
			{
				{TEXT("Beams"),
					[](const FShowFrame& Frame) -> double {
			return Projector(Frame).Beams;
		}},
				{TEXT("Pan"), Read(&Projector, &FLaserState::Pan)},
				{TEXT("Tilt"), Read(&Projector, &FLaserState::Tilt)},
				{TEXT("Width"), Read(&Projector, &FLaserState::Width)},
				{TEXT("Height"), Read(&Projector, &FLaserState::Height)},
				{TEXT("Roll"), Read(&Projector, &FLaserState::Roll)},
				{TEXT("Fill"), Read(&Projector, &FLaserState::Fill)},
				{TEXT("Phase"), Read(&Projector, &FLaserState::Phase)},
				{TEXT("Level"), Read(&Projector, &FLaserState::Level)},
			});
	}

	/**
	 * Programs the two on a desk.
	 */
	void Program(Perihelion::FDesk& Desk) const
	{
		Desk.SetFixtures({{Fixture}});
		Desk.SetLasers({{Laser}});
	}
};

/**
 * What a desk asks for at a beat it holds.
 */
static Perihelion::FShowFrame AskedAt(Perihelion::FDesk& Desk, const double Beat)
{
	FPerihelionShowParameters Show;
	Show.Clock.Beat = Beat;
	Desk.SetShow(Show);

	return Desk.Targets();
}

/**
 * The state's field of a layer.
 */
template <typename ValueType> static TFunction<double(const Perihelion::FScreenLayer&)> Read(ValueType Perihelion::FScreenLayer::* const Field)
{
	return [Field](const Perihelion::FScreenLayer& Layer) -> double {
		return Layer.*Field;
	};
}

/**
 * The state's field of where a layer is.
 */
static TFunction<double(const Perihelion::FScreenLayer&)> Read(double Perihelion::FScreenLayerPlace::* const Field)
{
	return [Field](const Perihelion::FScreenLayer& Layer) {
		return Layer.Place.*Field;
	};
}

/**
 * The state's field of what a layer does with its drawing.
 */
static TFunction<double(const Perihelion::FScreenLayer&)> Read(double Perihelion::FScreenDrawingLook::* const Field)
{
	return [Field](const Perihelion::FScreenLayer& Layer) {
		return Layer.DrawingLook.*Field;
	};
}

/**
 * The channels of a layer of the screens' content, those of
 * the first element of its drawing and of its mask among them.
 */
static TArray<TChannel<Perihelion::FScreenLayer>> ChannelsOf(FPerihelionScreenLayer& Asked)
{
	using namespace Perihelion;

	const FString Layers = TEXT("SetScreens.Command.Uses[].Layers[].");
	TArray<TChannel<FScreenLayer>> Channels;
	Collect<FScreenLayer>(Channels, Layers + TEXT("Elements[]."), *FPerihelionScreenDrawingElement::StaticStruct(), &Asked.Elements[0],
		{
			{TEXT("Level"),
				[](const FScreenLayer& Layer) {
		return Layer.DrawingLook.Elements[0].Level;
	}},
			{TEXT("Draw"),
				[](const FScreenLayer& Layer) {
		return Layer.DrawingLook.Elements[0].Draw.Get(-1.0);
	}},
		});
	const TMap<FString, TFunction<double(const FScreenLayer&)>> Shown = {
		{TEXT("PaletteShift"), Read(&FScreenLayer::PaletteShift)},
		{TEXT("Phase"),
			[](const FScreenLayer& Layer) {
		return Layer.Cycle.Phase;
	}},
		{TEXT("Count"), Read(&FScreenLayer::Count)},
		{TEXT("Detail"), Read(&FScreenLayer::Detail)},
		{TEXT("Density"), Read(&FScreenLayer::Density)},
		{TEXT("Width"), Read(&FScreenLayer::Width)},
		{TEXT("Softness"), Read(&FScreenLayer::Softness)},
		{TEXT("Glow"), Read(&FScreenLayer::Glow)},
		{TEXT("Distortion"), Read(&FScreenLayer::Distortion)},
		{TEXT("First"), Read(&FScreenLayer::First)},
		{TEXT("Second"), Read(&FScreenLayer::Second)},
		{TEXT("Contrast"), Read(&FScreenLayer::Contrast)},
		{TEXT("PositionAcross"),
			[](const FScreenLayer& Layer) {
		return Layer.Place.Position.X;
	}},
		{TEXT("PositionUp"),
			[](const FScreenLayer& Layer) {
		return Layer.Place.Position.Y;
	}},
		{TEXT("Scale"), Read(&FScreenLayerPlace::Scale)},
		{TEXT("Stretch"), Read(&FScreenLayerPlace::Stretch)},
		{TEXT("Rotation"), Read(&FScreenLayerPlace::Rotation)},
		{TEXT("RepeatAcross"), Read(&FScreenLayer::RepeatAcross)},
		{TEXT("RepeatUp"), Read(&FScreenLayer::RepeatUp)},
		{TEXT("Segments"), Read(&FScreenLayer::Segments)},
		{TEXT("Level"), Read(&FScreenLayer::Level)},
		{TEXT("Draw"), Read(&FScreenDrawingLook::Draw)},
		{TEXT("Trace"), Read(&FScreenDrawingLook::Trace)},
		{TEXT("Outline"), Read(&FScreenDrawingLook::Outline)},
		{TEXT("Fill"), Read(&FScreenDrawingLook::Fill)},
		{TEXT("Reveal"), Read(&FScreenDrawingLook::Reveal)},
		{TEXT("RevealAngle"), Read(&FScreenDrawingLook::RevealAngle)},
	};
	Collect<FScreenLayer>(Channels, Layers, *FPerihelionScreenLayer::StaticStruct(), &Asked, Shown);

	TMap<FString, TFunction<double(const FScreenLayer&)>> ShownOfMask;

	for (const TPair<FString, TFunction<double(const FScreenLayer&)>>& Field : Shown)
	{
		ShownOfMask.Add(Field.Key, [Read = Field.Value](const FScreenLayer& Layer) {
			return Read(Layer.Mask[0]);
		});
	}

	Collect<FScreenLayer>(Channels, Layers + TEXT("Mask."), *FPerihelionScreenMask::StaticStruct(), &Asked.Mask, ShownOfMask);

	return Channels;
}

/**
 * The channels an effect's kind reads.
 */
static TArray<TChannel<Perihelion::FScreenEffect>> ChannelsOf(FPerihelionScreenEffect& Asked)
{
	using namespace Perihelion;

	const FScreenEffectFields& Fields = FScreenEffectKind::Of(static_cast<EScreenEffect>(Asked.Kind)).Fields;
	const FString Kind = StaticEnum<EPerihelionScreenEffectKind>()->GetNameStringByValue(static_cast<int64>(Asked.Kind));
	TArray<TChannel<FScreenEffect>> Channels;

	/**
	 * Adds one where the kind reads it.
	 */
	const auto Add = [&Channels, &Kind](const TCHAR* const Name, const TOptional<CommandRanges::FRange>& Range, FPerihelionNumbers* const Numbers, FPerihelionCounts* const Counts, TFunction<double(const FScreenEffect&)>&& Shown) {
		if (Range)
		{
			Channels.Add({.Name = Kind + TEXT("'s ") + Name, .Ends = *Range, .Numbers = Numbers, .Counts = Counts, .Shown = MoveTemp(Shown)});
		}
	};
	Add(TEXT("Wet"), CommandRanges::FRange{0.0, 1.0}, &Asked.Wet, nullptr, [](const FScreenEffect& Effect) {
		return Effect.Wet;
	});
	Add(TEXT("Amount"), Fields.Amount, &Asked.Amount, nullptr, [](const FScreenEffect& Effect) {
		return Effect.Amount;
	});
	Add(TEXT("Angle"), Fields.Angle, &Asked.Angle, nullptr, [](const FScreenEffect& Effect) {
		return Effect.Angle;
	});
	Add(TEXT("Size"), Fields.Size, &Asked.Size, nullptr, [](const FScreenEffect& Effect) {
		return Effect.Size;
	});
	Add(TEXT("Count"), Fields.Count, nullptr, &Asked.Count, [](const FScreenEffect& Effect) -> double {
		return Effect.Count;
	});

	return Channels;
}

/**
 * Tests the channels of a layer or an effect, which `HeldAt`
 * gives at a beat as a use of the screens holds what was asked.
 */
template <typename StateType, typename AskedType> void TestScreens(AskedType& Asked, const TFunctionRef<StateType(const AskedType& Asked, double Beat)>& HeldAt)
{
	const TArray<TChannel<StateType>> Channels = ChannelsOf(Asked);
	/**
	 * What was asked at a beat.
	 */
	const auto At = [&Asked, &HeldAt](const double Beat) {
		return HeldAt(Asked, Beat);
	};

	for (const TChannel<StateType>& Channel : Channels)
	{
		Snap(Channel);
	}

	TestFollowed<StateType>(Channels, At);

	for (const TChannel<StateType>& Channel : Channels)
	{
		Swing(Channel);
	}

	TestKept<StateType>(Channels, At);
}

END_DEFINE_SPEC(FPhasedChannelsSpec)

void FPhasedChannelsSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("every channel of a head and a projector"), [this]() {
		It(TEXT("goes through its phaser's steps"), [this]() {
			const FRig Rig;

			for (const TChannel<FShowFrame>& Channel : Rig.Channels)
			{
				Snap(Channel);
			}

			FDesk Desk;
			Rig.Program(Desk);
			TestFollowed<FShowFrame>(Rig.Channels, [&Desk](const double Beat) {
				return AskedAt(Desk, Beat);
			});
		});

		It(TEXT("stays in its range under a phaser and the widest swing, as asked and as the mechanics have it"), [this]() {
			const FRig Rig;

			for (const TChannel<FShowFrame>& Channel : Rig.Channels)
			{
				Snap(Channel);
				Swing(Channel);
			}

			FDesk Desk;
			Rig.Program(Desk);
			TestKept<FShowFrame>(Rig.Channels, [&Desk](const double Beat) {
				return AskedAt(Desk, Beat);
			});

			TArray<TChannel<FShowFrame>> Moved = Rig.Channels;

			// The wheel goes from its last place to its first the shorter way, on past the last.
			for (TChannel<FShowFrame>& Channel : Moved)
			{
				Channel.Ends.Highest += Channel.Name == TEXT("StaticGobo") ? 1.0 : 0.0;
			}

			FDesk Playing;
			Playing.SetTransport({.Seconds = 16.0});
			Rig.Program(Playing);

			for (int32 Step = 0; Step < 240; ++Step)
			{
				Playing.Advance(1.0 / 60.0);
				const FShowFrame Frame = Playing.Frame();
				TestWithin<FShowFrame>(Moved, Frame, Frame.Show.Clock.Beat);
			}
		});
	});

	Describe(TEXT("every channel of the screens"), [this]() {
		It(TEXT("goes through its phaser's steps in a layer, and stays in its range under a swing"), [this]() {
			const FColorPresets Presets;
			const FScreenDrawings Drawings;
			FPerihelionScreenLayer Asked;
			Asked.Name = TEXT("Base");
			// A drawing has every channel of the other generators and its own.
			Asked.Generator = EPerihelionScreenGenerator::Drawing;
			Asked.Elements.AddDefaulted_GetRef().Id = TEXT("mark");
			Asked.Mask.Drawing = TEXT("Logo");
			TestScreens<FScreenLayer, FPerihelionScreenLayer>(Asked, [&Presets, &Drawings](const FPerihelionScreenLayer& Layer, const double Beat) {
				return FHeldScreenLayer(Layer, {}).At({.Presets = Presets, .Palette = {}, .Clock = {.Beat = Beat}}, {FLinearColor::White}, Drawings);
			});
		});

		It(TEXT("does so in every kind of effect that reads it"), [this]() {
			for (int32 Kind = 0; Kind < static_cast<int32>(EScreenEffect::Count); ++Kind)
			{
				FPerihelionScreenEffect Asked;
				Asked.Kind = static_cast<EPerihelionScreenEffectKind>(Kind);
				TestScreens<FScreenEffect, FPerihelionScreenEffect>(Asked, [](const FPerihelionScreenEffect& Effect, const double Beat) {
					return FHeldScreenEffect(Effect).At({.Beat = Beat});
				});
			}
		});
	});
}

#endif
