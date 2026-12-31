#include "Misc/AutomationTest.h"

#include "Async/Async.h"
#include "UObject/Class.h"

#include "PerihelionScreenEffectKind.h"
#include "PerihelionScreenGenerator.h"
#include "Score.h"
#include "Stage/CommandRanges.h"
#include "Stage/Desk.h"
#include "Stage/ScreenDefaults.h"
#include "Stage/ScreenEffects.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a layer and an effect are drawn with where a command leaves a parameter out, against what a command may ask for.
 */
BEGIN_DEFINE_SPEC(FScreenDefaultsSpec, "Perihelion.ScreenDefaults", EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter)

/**
 * Tests that a value lies in a range.
 */
void TestWithin(const FString& What, const double Value, const Perihelion::CommandRanges::FRange& Range)
{
	TestTrue(FString::Printf(TEXT("%s, %.10g, lies in %.10g to %.10g"), *What, Value, Range.Lowest, Range.Highest), Value >= Range.Lowest && Value <= Range.Highest);
}

/**
 * Tests that a layer's default is one a command could give, by the pattern of its field.
 */
void TestDeclared(const FString& Generator, const TCHAR* const Field, const double Value)
{
	using namespace Perihelion::CommandRanges;

	const FString What = Generator + TEXT("'s ") + Field;
	const FDeclared* const Declared = Find(FString(TEXT("SetScreens.Command.Uses[].Layers[].")) + Field);

	if (!TestNotNull(*What, Declared))
	{
		return;
	}

	if (const FRangeOrOff* const OrOff = Declared->Bound.TryGet<FRangeOrOff>())
	{
		if (Value != 0.0)
		{
			TestWithin(What, Value, OrOff->Range);
		}

		return;
	}

	TestWithin(What, Value, Declared->Bound.Get<FRange>());
}

/**
 * Tests that an effect's default is one its kind takes, and nothing where the kind does not read it.
 */
void TestRead(const FString& What, const double Value, const TOptional<Perihelion::CommandRanges::FRange>& Range)
{
	if (Range)
	{
		TestWithin(What, Value, *Range);
	}
}

/**
 * How many times a second the desk advances, as often as a display shows a frame.
 */
static constexpr double StepsASecond = 60.0;

/**
 * How much of the show a generator's picture is played for: all of it, so that a picture is met by every light.
 */
static constexpr double PlayedSeconds = Perihelion::Score::LoopSeconds;

/**
 * How many flashes a picture may lose in the whole show, where it meets a hit of the show's own.
 */
static constexpr int32 MostFlashesHeldBack = 1;

/**
 * The stack of a thread that plays a show of its own, in bytes, as large as the main thread's: the desk's look ahead
 * holds whole states of the show, which are too large for the stack of the engine's workers.
 */
static constexpr uint32 PlayingStackBytes = 8 * 1024 * 1024;

/**
 * How many flashes the limit on flicker leaves out while the show plays a stretch of `Seconds` from its start with a
 * generator's picture on every panel, all of it at its defaults.
 */
static int32 FlashesHeldBack(const EPerihelionScreenGenerator Generator, const double Seconds)
{
	const TUniquePtr<Perihelion::FDesk> Desk = MakeUnique<Perihelion::FDesk>();
	Desk->SetTransport({.Seconds = 0.0, .bIsPlaying = true});
	FPerihelionScreenUse Use;
	FPerihelionScreenLayer& Layer = Use.Layers.AddDefaulted_GetRef();
	Layer.Name = TEXT("Picture");
	Layer.Generator = Generator;
	Desk->SetScreens({{Use}});

	for (int32 Step = 0; Step < FMath::RoundToInt32(Seconds * StepsASecond); ++Step)
	{
		Desk->Advance(1.0 / StepsASecond);
	}

	return Desk->State().FlashesHeldBack;
}

END_DEFINE_SPEC(FScreenDefaultsSpec)

void FScreenDefaultsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("give each generator a layer of its own that a command could give too"), [this]() {
		const UEnum* const Generators = StaticEnum<EPerihelionScreenGenerator>();

		for (int32 Place = 0; Place < static_cast<int32>(EScreenGenerator::ProgrammedCount); ++Place)
		{
			const FString Name = Generators->GetNameStringByValue(Place);
			const FScreenLayer& Layer = ScreenDefaults::LayerOf(static_cast<EScreenGenerator>(Place));
			TestEqual(Name + TEXT("'s generator"), static_cast<int32>(Layer.Generator), Place);

			const TPair<const TCHAR*, double> Fields[] = {
				{TEXT("Beats"), Layer.Cycle.Beats},
				{TEXT("Count.Values[]"), Layer.Count},
				{TEXT("Detail.Values[]"), Layer.Detail},
				{TEXT("Density.Values[]"), Layer.Density},
				{TEXT("Width.Values[]"), Layer.Width},
				{TEXT("Softness.Values[]"), Layer.Softness},
				{TEXT("Glow.Values[]"), Layer.Glow},
				{TEXT("Distortion.Values[]"), Layer.Distortion},
				{TEXT("First.Values[]"), Layer.First},
				{TEXT("Second.Values[]"), Layer.Second},
				{TEXT("Contrast.Values[]"), Layer.Contrast},
				{TEXT("Level.Values[]"), Layer.Level},
			};

			for (const TPair<const TCHAR*, double>& Field : Fields)
			{
				TestDeclared(Name, Field.Key, Field.Value);
			}
		}
	});

	It(TEXT("give each generator a picture that plays through the show under the limit on flicker"), [this]() {
		TMap<EPerihelionScreenGenerator, TFuture<int32>> HeldBack;

		for (int32 Place = 0; Place < static_cast<int32>(EScreenGenerator::ProgrammedCount); ++Place)
		{
			const EPerihelionScreenGenerator Generator = static_cast<EPerihelionScreenGenerator>(Place);

			// With no drawing named, `Drawing` shows nothing.
			if (Generator != EPerihelionScreenGenerator::Drawing)
			{
				HeldBack.Add(Generator, AsyncThread([Generator]() {
					return FlashesHeldBack(Generator, PlayedSeconds);
				}, PlayingStackBytes));
			}
		}

		for (const TPair<EPerihelionScreenGenerator, TFuture<int32>>& Played : HeldBack)
		{
			const FString Name = StaticEnum<EPerihelionScreenGenerator>()->GetNameStringByValue(static_cast<int64>(Played.Key));
			const int32 Flashes = Played.Value.Get();
			TestTrue(FString::Printf(TEXT("%s loses %d flashes"), *Name, Flashes), Flashes <= MostFlashesHeldBack);
		}
	});

	It(TEXT("give each effect what its own kind takes, within what the command declares"), [this]() {
		const UEnum* const Kinds = StaticEnum<EPerihelionScreenEffectKind>();
		const FString Effects = TEXT("SetScreens.Command.Uses[].Layers[].Effects[].");

		for (int32 Place = 0; Place < static_cast<int32>(EScreenEffect::Count); ++Place)
		{
			const FString Name = Kinds->GetNameStringByValue(Place);
			const EScreenEffect Kind = static_cast<EScreenEffect>(Place);
			const FScreenEffect& Effect = FScreenEffectKind::Of(Kind).Plain;
			const FScreenEffectFields& Fields = FScreenEffectKind::Of(Kind).Fields;
			TestTrue(Name + TEXT("'s kind"), Effect.Kind == Kind);
			TestRead(Name + TEXT("'s Amount"), Effect.Amount, Fields.Amount);
			TestRead(Name + TEXT("'s Angle"), Effect.Angle, Fields.Angle);
			TestRead(Name + TEXT("'s Size"), Effect.Size, Fields.Size);
			TestRead(Name + TEXT("'s Count"), Effect.Count, Fields.Count);

			const TPair<const TCHAR*, TOptional<CommandRanges::FRange>> Ranges[] = {{TEXT("Amount"), Fields.Amount}, {TEXT("Angle"), Fields.Angle}, {TEXT("Size"), Fields.Size}, {TEXT("Count"), Fields.Count}};

			for (const TPair<const TCHAR*, TOptional<CommandRanges::FRange>>& Range : Ranges)
			{
				if (Range.Value)
				{
					const CommandRanges::FRange& Widest = CommandRanges::Find(Effects + Range.Key + TEXT(".Values[]"))->Bound.Get<CommandRanges::FRange>();
					TestWithin(Name + TEXT("'s lowest ") + Range.Key, Range.Value->Lowest, Widest);
					TestWithin(Name + TEXT("'s highest ") + Range.Key, Range.Value->Highest, Widest);
				}
			}
		}
	});
}

#endif
