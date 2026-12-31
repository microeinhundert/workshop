#include "Misc/AutomationTest.h"

#include "Screens/ScreenMoment.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * A layer of the screens' content at one moment.
 */
BEGIN_DEFINE_SPEC(FScreenMomentSpec, "Perihelion.ScreenMoment", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A layer whose cycle takes four beats.
 */
static Perihelion::FScreenLayer Layer()
{
	Perihelion::FScreenLayer Layer;
	Layer.Palette = {FLinearColor::Red, FLinearColor::Green};

	return Layer;
}

END_DEFINE_SPEC(FScreenMomentSpec)

void FScreenMomentSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("starts a cycle on the beat and counts the cycles gone"), [this]() {
		const ScreenText::FStageScreenLayer Drawn = ScreenMoment::LayerAt(Layer(), 9.0);
		TestEqual(TEXT("cycle"), Drawn.Layer.Cycle, 0.25f);
		TestEqual(TEXT("turn"), Drawn.Layer.Turn, 2);
	});

	It(TEXT("runs ahead by its phase, back over the start too"), [this]() {
		FScreenLayer Behind = Layer();
		Behind.Cycle.Phase = -90.0;
		const ScreenText::FStageScreenLayer Drawn = ScreenMoment::LayerAt(Behind, 0.0);
		TestEqual(TEXT("cycle"), Drawn.Layer.Cycle, 0.75f);
		TestEqual(TEXT("turn"), Drawn.Layer.Turn, -1);
	});

	It(TEXT("stands still at no beats a cycle, where its phase puts it"), [this]() {
		FScreenLayer Held = Layer();
		Held.Cycle = {.Beats = 0.0, .Phase = 180.0};
		TestEqual(TEXT("early"), ScreenMoment::LayerAt(Held, 1.0).Layer.Cycle, 0.5f);
		TestEqual(TEXT("late"), ScreenMoment::LayerAt(Held, 77.0).Layer.Cycle, 0.5f);
	});

	It(TEXT("moves as finely after hours as at the start"), [this]() {
		const float Step = ScreenMoment::LayerAt(Layer(), 400000.01).Layer.Cycle - ScreenMoment::LayerAt(Layer(), 400000.0).Layer.Cycle;
		TestEqual(TEXT("a hundredth of a beat"), Step, 0.0025f, 1e-6f);
	});

	It(TEXT("hands on its colours, and its effects in their order, each on its own beats"), [this]() {
		FScreenLayer Put = Layer();
		Put.Effects = {{.Kind = EScreenEffect::Warp, .Beats = 8.0}, {.Kind = EScreenEffect::Invert}};
		const ScreenText::FStageScreenLayer Drawn = ScreenMoment::LayerAt(Put, 2.0);
		TestEqual(TEXT("colours"), Drawn.StopCount, 2);
		TestEqual(TEXT("second colour"), Drawn.Stops[1].y, 1.0f);
		TestEqual(TEXT("first effect"), Drawn.Effects[0].Kind, ScreenText::StageEffectWarp);
		TestEqual(TEXT("its cycle"), Drawn.Effects[0].Cycle, 0.25f);
		TestEqual(TEXT("second effect"), Drawn.Effects[1].Kind, ScreenText::StageEffectInvert);
		TestEqual(TEXT("no third"), Drawn.Effects[2].Kind, ScreenText::StageEffectNone);
	});
}

#endif
