#include "Misc/AutomationTest.h"

#include "Stage/ScreenLimits.h"
#include "Stage/ScreenStackBudget.h"
#include "Svg/SvgBuild.h"
#include "Svg/SvgReader.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Whether the stage has time to draw a stack, and what the answer says where it has not.
 */
BEGIN_DEFINE_SPEC(FScreenStackBudgetSpec, "Perihelion.ScreenStackBudget", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The drawings the stacks name: Line, one line, which draws two pictures a texel.
 */
Perihelion::FScreenDrawings Drawings;

/**
 * A layer of a name whose picture echoes so many times.
 */
static FPerihelionScreenLayer Echoing(const TCHAR* const Name, const int32 Echoes)
{
	FPerihelionScreenLayer Layer;
	Layer.Name = Name;
	Layer.Effects = Echo(Echoes);

	return Layer;
}

/**
 * The effect that echoes a picture so many times.
 */
static TArray<FPerihelionScreenEffect> Echo(const int32 Echoes)
{
	FPerihelionScreenEffect Effect;
	Effect.Kind = EPerihelionScreenEffectKind::Echo;
	Effect.Count.Values = {Echoes};

	return {Effect};
}

/**
 * Why a stack may not be drawn in a use.
 */
TOptional<Perihelion::FRefusal> RefusalOf(const TConstArrayView<FPerihelionScreenLayer> Stack, const FPerihelionScreenUse& Use = {}) const
{
	return Perihelion::ScreenStackBudget::RefusalOf(Stack, Use, Drawings, TEXT("Command.Presets[0].Layers"), TEXT(" as Tide"));
}

/**
 * Tests that a refusal is of the stack's field and says all of this after its path.
 */
void TestAnswer(const TOptional<Perihelion::FRefusal>& Refusal, const FString& Answer)
{
	if (TestTrue(TEXT("The stack is refused"), Refusal.IsSet()))
	{
		TestEqual(TEXT("The field"), Refusal->Field.Get(TEXT("none")), FString(TEXT("Command.Presets[0].Layers")));
		TestEqual(TEXT("The answer"), Refusal->Message, TEXT("Command.Presets[0].Layers") + Answer);
	}
}

END_DEFINE_SPEC(FScreenStackBudgetSpec)

void FScreenStackBudgetSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		const auto Picture = SvgReader::PictureOf(TEXT("<svg viewBox=\"0 0 64 64\"><path fill=\"none\" stroke=\"red\" stroke-width=\".2\" d=\"M4 31H60\"/></svg>"));
		Drawings = {};
		Drawings.Store({TEXT("Line"), MakeShared<const FSvgDrawing>(SvgBuild::DrawingOf(Picture.GetValue()).StealValue())});
	});

	It(TEXT("takes a stack of as many pictures as the stage has time for, and refuses one more by the field it is asked of"), [this]() {
		const TArray<FPerihelionScreenLayer> Full = {Echoing(TEXT("A"), 8), Echoing(TEXT("B"), 8), Echoing(TEXT("C"), 8)};
		TestEqual(TEXT("As many as there may be"), ScreenLimits::MostPictures, 24);
		TestFalse(TEXT("A full stack is refused"), RefusalOf(Full).IsSet());

		TArray<FPerihelionScreenLayer> More = Full;
		More.Add(Echoing(TEXT("D"), 1));
		TestAnswer(
			RefusalOf(More), TEXT(" draws 25 pictures a texel as Tide; a stack draws 24 at most: one for each layer, times its echoes, times three where a Split or a Glitch parts its colours, and times three where a Posterise cuts its light into steps. "
								  "Take out a layer, an Echo, a Split, a Glitch or a Posterise, or lower the Count of an Echo."));
	});

	It(TEXT("counts what the use's overrides change"), [this]() {
		const TArray<FPerihelionScreenLayer> Stack = {Echoing(TEXT("A"), 8), Echoing(TEXT("B"), 8), Echoing(TEXT("C"), 1)};
		FPerihelionScreenUse Use;
		FPerihelionScreenOverride& Override = Use.Overrides.AddDefaulted_GetRef();
		Override.Name = TEXT("c");
		Override.Effects = Echo(8);
		TestFalse(TEXT("A stack its override fills is refused"), RefusalOf(Stack, Use).IsSet());

		Override.Effects.AddDefaulted_GetRef().Kind = EPerihelionScreenEffectKind::Split;
		TestTrue(TEXT("One its override overfills is"), RefusalOf(Stack, Use).IsSet());
	});

	It(TEXT("names the dearest layer and what to take out where a layer shows a drawing or is masked with one"), [this]() {
		FPerihelionScreenLayer Mark = Echoing(TEXT("Mark"), 8);
		Mark.Generator = EPerihelionScreenGenerator::Drawing;
		Mark.Drawing = TEXT("Line");
		const TOptional<FRefusal> Refusal = RefusalOf({Mark, Echoing(TEXT("Haze"), 8), Echoing(TEXT("Base"), 1)});

		if (TestTrue(TEXT("The stack is refused"), Refusal.IsSet()))
		{
			TestTrue(FString::Printf(TEXT("\"%s\" names the layer and its drawing"), *Refusal->Message), Refusal->Message.Contains(TEXT("of them in the layer Mark, which shows a drawing; a stack draws 24 at most. Take out")));
		}
	});
}

#endif
