#include "Misc/AutomationTest.h"
#include "UObject/Class.h"

#include "PerihelionScreenGenerator.h"
#include "Score.h"
#include "Screens/ScreenLight.h"
#include "Screens/ScreenPanels.h"
#include "Screens/ScreenUses.h"
#include "Stage/ScreenDefaults.h"
#include "Stage/ScreenEffects.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a picture of each generator takes the processor, which works out the light of the LED panels at every step of
 * the desk. A full stack is to take about 3 ms of a step at most (ADR 0042).
 *
 * A limit in milliseconds would fail whenever another program takes the processor. So a layer is timed on one thread
 * against a yardstick, some plain arithmetic of this Spec, in rounds that take turns. The shortest of many short rounds
 * of either is one that nothing interrupted, and their ratio says how much work the layer is.
 */
BEGIN_DEFINE_SPEC(FScreenGeneratorCostSpec, "Perihelion.ScreenGeneratorCost", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The most a layer that draws a quarter of a full stack's pictures may take at a place, in
 * yardsticks. On the M2 Max of the stage's Mac 46 of them are about 1 ms of a step with
 * four such layers, so this is about 3.5 ms: what ADR 0042 calls at the limit still passes.
 * An x86 processor is quicker at the yardstick's sines than at a layer, by a fifth more than
 * that Mac is, so the same layers count for more of them there and take no more of a step.
 */
static constexpr double Most = PLATFORM_CPU_ARM_FAMILY ? 160.0 : 195.0;

/**
 * How often a layer over that is timed before it counts: a busy machine can only make it look dearer for a while.
 */
static constexpr int32 Tries = 3;

/**
 * How many times a layer and the yardstick are timed in turn.
 */
static constexpr int32 Rounds = 24;

/**
 * How many times the yardstick's arithmetic runs in a round.
 */
static constexpr int32 YardstickSteps = 20000;

/**
 * How long something takes, seconds.
 */
static double SecondsOf(const TFunctionRef<void()>& Work)
{
	const double Start = FPlatformTime::Seconds();
	Work();

	return FPlatformTime::Seconds() - Start;
}

/**
 * A layer of a generator as dear as it may be asked for: a full stack's
 * quarter of the pictures, with the effects that cost the most round them.
 */
static Perihelion::FScreenLayer Laden(Perihelion::FScreenLayer Layer)
{
	using Perihelion::EScreenEffect;
	using Perihelion::FScreenEffectKind;

	Layer.Effects = {FScreenEffectKind::Of(EScreenEffect::Twirl).Plain, FScreenEffectKind::Of(EScreenEffect::Warp).Plain, FScreenEffectKind::Of(EScreenEffect::Echo).Plain, FScreenEffectKind::Of(EScreenEffect::Split).Plain};
	Layer.Effects[2].Count = 2;
	Layer.Palette = {FLinearColor::Red, FLinearColor::Blue};

	return Layer;
}

/**
 * The layers of a generator that are timed: as it comes, and with the most forms, octaves
 * and bends at either end of its density and its own two parameters, at two sizes.
 */
static TArray<Perihelion::FScreenLayer> LayersOf(const Perihelion::EScreenGenerator Generator)
{
	TArray<Perihelion::FScreenLayer> Layers = {Laden(Perihelion::ScreenDefaults::LayerOf(Generator))};

	for (int32 Way = 0; Way < 16; ++Way)
	{
		Perihelion::FScreenLayer Layer = Layers[0];
		Layer.Count = 64;
		Layer.Detail = 5;
		Layer.Density = (Way & 8) != 0 ? 1.0 : 0.0;
		Layer.Distortion = 2.0;
		Layer.Segments = 24;
		Layer.First = (Way & 1) != 0 ? 1.0 : 0.0;
		Layer.Second = (Way & 2) != 0 ? 1.0 : 0.0;
		Layer.Place.Scale = (Way & 4) != 0 ? 0.3 : 1.0;
		Layers.Add(Layer);
	}

	return Layers;
}

/**
 * How many yardsticks a layer takes at a place, over every LED face.
 */
static double WorkOf(const Perihelion::FScreenLayer& Layer)
{
	Perihelion::FScreenUse Use;
	Use.Layers = {Layer};

	for (int32 Panel = 0; Panel < Perihelion::ScreenPanels::Count; ++Panel)
	{
		Use.Panels.Add({.Panel = Panel, .Place = Panel});
		Use.LaidOn.Add(Panel);
	}

	Perihelion::FShowFrame Frame = Perihelion::Score::FrameAt(16.25);
	Frame.ScreenUses = {Use};
	const TArray<Perihelion::FScreenUseDrawing> Drawings = Perihelion::ScreenUses::DrawingsOf(Frame);
	double Least = MAX_dbl;
	double Yardstick = MAX_dbl;
	// What is worked out is kept, or the compiler would leave the work out.
	volatile double Kept = 0.0;

	for (int32 Round = 0; Round < Rounds; ++Round)
	{
		Least = FMath::Min(Least, SecondsOf([&Drawings, &Kept] {
			FLinearColor Sum = FLinearColor::Black;

			for (const auto& Face : Drawings[0].Faces)
			{
				for (const double Across : {-0.6, 0.0, 0.6})
				{
					Sum += Perihelion::ScreenLight::ColorAt(Drawings[0].Layers, Face, FVector2D(Across, 0.8 * Across));
				}
			}

			Kept = Kept + Sum.R;
		}));
		Yardstick = FMath::Min(Yardstick, SecondsOf([&Kept] {
			double Sum = 0.0;

			for (int32 Step = 0; Step < YardstickSteps; ++Step)
			{
				Sum = FMath::Sin(Sum + Step) + FMath::Exp(-FMath::Abs(Sum));
			}

			Kept = Kept + Sum;
		}));
	}

	return Least / (3 * Drawings[0].Faces.Num()) / (Yardstick / YardstickSteps);
}

END_DEFINE_SPEC(FScreenGeneratorCostSpec)

void FScreenGeneratorCostSpec::Define()
{
	using namespace Perihelion;

	for (int32 Number = 0; Number < static_cast<int32>(EScreenGenerator::ProgrammedCount); ++Number)
	{
		const EScreenGenerator Generator = static_cast<EScreenGenerator>(Number);

		// What a drawing costs hangs on its SVG (`SvgCostSpec.cpp`).
		if (Generator == EScreenGenerator::Drawing)
		{
			continue;
		}

		const FString Name = StaticEnum<EPerihelionScreenGenerator>()->GetNameStringByValue(Number);

		It(FString::Printf(TEXT("keeps a full stack of %s within a step of the desk"), *Name), [this, Generator] {
			double Dearest = 0.0;

			for (const FScreenLayer& Layer : LayersOf(Generator))
			{
				double Work = WorkOf(Layer);

				for (int32 Try = 1; Try < Tries && Work > Most; ++Try)
				{
					Work = FMath::Min(Work, WorkOf(Layer));
				}

				Dearest = FMath::Max(Dearest, Work);
			}

			AddInfo(FString::Printf(TEXT("%.0f yardsticks a place"), Dearest));
			TestTrue(FString::Printf(TEXT("%.0f yardsticks a place are at most %.0f"), Dearest, Most), Dearest <= Most);
		});
	}
}

#endif
