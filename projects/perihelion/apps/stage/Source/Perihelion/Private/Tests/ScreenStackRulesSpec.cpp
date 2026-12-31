#include "Misc/AutomationTest.h"

#include "Stage/ScreenLimits.h"
#include "Stage/ScreenStackRules.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a stack of the screens may hold, asked with its layers and overrides themselves.
 */
BEGIN_DEFINE_SPEC(FScreenStackRulesSpec, "Perihelion.ScreenStackRules", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * A layer or an override of a name.
 */
template <typename NamedType> static NamedType Named(const FString& Name)
{
	NamedType Part;
	Part.Name = Name;

	return Part;
}

/**
 * So many layers or overrides of a name each.
 */
template <typename NamedType> static TArray<NamedType> Many(const int32 Count)
{
	TArray<NamedType> Parts;

	for (int32 Part = 0; Part < Count; ++Part)
	{
		Parts.Add(Named<NamedType>(FString::Printf(TEXT("L%d"), Part)));
	}

	return Parts;
}

/**
 * An effect of a kind.
 */
static FPerihelionScreenEffect Of(const EPerihelionScreenEffectKind Kind)
{
	FPerihelionScreenEffect Effect;
	Effect.Kind = Kind;

	return Effect;
}

/**
 * Why a layer that Rings draws may not be taken.
 */
static TOptional<Perihelion::FRefusal> OfLayer(const FPerihelionScreenLayer& Layer)
{
	return Perihelion::ScreenStackRules::RefusalOf(Layer, TEXT("Rings"), TEXT("Layer"));
}

/**
 * Why an effect with a kind may not be taken.
 */
static TOptional<Perihelion::FRefusal> OfEffect(const FPerihelionScreenEffect& Effect)
{
	return Perihelion::ScreenStackRules::RefusalOf(Effect, true, TEXT("Effect"));
}

/**
 * Tests that something is taken.
 */
void TestTaken(const TCHAR* const What, const TOptional<Perihelion::FRefusal>& Refusal)
{
	TestFalse(FString::Printf(TEXT("%s is taken, refused: %s"), What, Refusal ? *Refusal->Message : TEXT("")), Refusal.IsSet());
}

/**
 * Tests that a refusal names a field and says why after its path.
 */
void TestRefusal(const TOptional<Perihelion::FRefusal>& Refusal, const FString& Field, const FString& Why)
{
	if (TestTrue(FString::Printf(TEXT("%s is refused for \"%s\""), *Field, *Why), Refusal.IsSet()))
	{
		TestEqual(TEXT("The field"), Refusal->Field.Get(TEXT("none")), Field);
		TestEqual(TEXT("The answer"), Refusal->Message, Field + Why);
	}
}

END_DEFINE_SPEC(FScreenStackRulesSpec)

void FScreenStackRulesSpec::Define()
{
	using namespace Perihelion;
	using enum EPerihelionScreenEffectKind;

	It(TEXT("take a layer with a name and a generator, and as many colours, effects and elements as it may have"), [this]() {
		FPerihelionScreenLayer Layer = Named<FPerihelionScreenLayer>(TEXT("Base"));
		TestTaken(TEXT("A plain layer"), OfLayer(Layer));
		TestRefusal(ScreenStackRules::RefusalOf(Layer, FString(), TEXT("Layer")), TEXT("Layer"), TEXT(" gives no Generator to draw it."));
		TestRefusal(OfLayer({}), TEXT("Layer"), TEXT(" gives no Name."));

		Layer.Palette.SetNum(ScreenLimits::MostStops);
		Layer.Effects.SetNum(ScreenLimits::MostEffects);
		TestTaken(TEXT("A full layer"), OfLayer(Layer));

		Layer.Effects.SetNum(ScreenLimits::MostEffects + 1);
		TestRefusal(OfLayer(Layer), TEXT("Layer.Effects"), TEXT(" lists 5 effects; a layer has 4 at most."));

		Layer.Palette.SetNum(ScreenLimits::MostStops + 1);
		TestRefusal(OfLayer(Layer), TEXT("Layer.Palette"), TEXT(" lists 6 colours; a palette has 5 at most."));

		FPerihelionScreenLayer Changing = Named<FPerihelionScreenLayer>(TEXT("Base"));

		for (int32 Element = 0; Element < ScreenLimits::MostElements; ++Element)
		{
			Changing.Elements.AddDefaulted_GetRef().Id = FString::Printf(TEXT("e%d"), Element);
		}

		TestTaken(TEXT("As many elements as there may be"), OfLayer(Changing));
		Changing.Elements.AddDefaulted_GetRef().Id = TEXT("more");
		TestRefusal(OfLayer(Changing), TEXT("Layer.Elements"), TEXT(" lists 33 elements; a layer changes 32 at most."));

		Changing.Elements.SetNum(2);
		Changing.Elements[1].Id = TEXT("E0");
		TestTaken(TEXT("Two ids that differ in a capital"), OfLayer(Changing));
		Changing.Elements[1].Id = TEXT("e0");
		TestRefusal(OfLayer(Changing), TEXT("Layer.Elements[1].Id"), TEXT(" is e0, which an entry before it has."));
	});

	It(TEXT("take a drawing where the generator reads one, and a mask with one to mask with"), [this]() {
		FPerihelionScreenLayer Layer = Named<FPerihelionScreenLayer>(TEXT("Base"));
		Layer.Drawing = TEXT("Logo");
		TestRefusal(OfLayer(Layer), TEXT("Layer.Drawing"), TEXT(" is not read by the generator Rings; a layer shows a drawing with the generator Drawing."));

		Layer.Generator = EPerihelionScreenGenerator::Drawing;
		TestTaken(TEXT("A layer that shows a drawing"), ScreenStackRules::RefusalOf(Layer, TEXT("Drawing"), TEXT("Layer")));
		Layer.Drawing.Reset();
		TestRefusal(ScreenStackRules::RefusalOf(Layer, TEXT("Drawing"), TEXT("Layer")), TEXT("Layer"), TEXT(" gives no Drawing to show: it names one that SetScreenDrawings stored."));

		FPerihelionScreenLayer Masked = Named<FPerihelionScreenLayer>(TEXT("Base"));
		Masked.Mask.Effects = {Of(Echo)};
		TestRefusal(OfLayer(Masked), TEXT("Layer.Mask"), TEXT(" gives no Drawing to mask with: it names one that SetScreenDrawings stored."));
		Masked.Mask.Drawing = TEXT("Logo");
		TestTaken(TEXT("A masked layer"), OfLayer(Masked));
	});

	It(TEXT("take an override with a name, which may leave its drawings to the layer"), [this]() {
		FPerihelionScreenOverride Override = Named<FPerihelionScreenOverride>(TEXT("Base"));
		Override.Drawing = TEXT("Logo");
		Override.Mask.Effects = {Of(Echo)};
		TestTaken(TEXT("One that changes a drawing and a mask"), ScreenStackRules::RefusalOf(Override, TEXT("Override")));
		TestRefusal(ScreenStackRules::RefusalOf(FPerihelionScreenOverride(), TEXT("Override")), TEXT("Override"), TEXT(" gives no Name."));

		Override.Effects.SetNum(ScreenLimits::MostEffects + 1);
		TestRefusal(ScreenStackRules::RefusalOf(Override, TEXT("Override")), TEXT("Override.Effects"), TEXT(" lists 5 effects; a layer has 4 at most."));

		Override.Effects.Reset();
		Override.Elements.SetNum(2);
		Override.Elements[0].Id = TEXT("mark");
		Override.Elements[1].Id = TEXT("mark");
		TestRefusal(ScreenStackRules::RefusalOf(Override, TEXT("Override")), TEXT("Override.Elements[1].Id"), TEXT(" is mark, which an entry before it has."));
	});

	It(TEXT("take an effect by what its kind reads, in the kind's range"), [this]() {
		FPerihelionScreenEffect Effect = Of(Warp);
		Effect.Amount = {.Values = {2.0}, .Swing = {.Steps = {{.Value = -2.0}, {.Value = 2.0}}}};
		TestTaken(TEXT("A warp to its ends"), OfEffect(Effect));
		TestRefusal(ScreenStackRules::RefusalOf(Effect, false, TEXT("Effect")), TEXT("Effect"), TEXT(" gives no Kind."));

		Effect.Amount.Values = {2.5};
		TestRefusal(OfEffect(Effect), TEXT("Effect.Amount.Values[0]"), TEXT(" is 2.5, outside 0 to 2 of the effect Warp."));
		Effect.Amount = {.Phaser = {.Steps = {{.Value = 0.0}, {.Value = 3.0}}}};
		TestRefusal(OfEffect(Effect), TEXT("Effect.Amount.Phaser.Steps[1].Value"), TEXT(" is 3, outside 0 to 2 of the effect Warp."));
		Effect.Amount = {.Values = {1.0}, .Swing = {.Steps = {{.Value = -3.0}, {.Value = 0.0}}}};
		TestRefusal(OfEffect(Effect), TEXT("Effect.Amount.Swing.Steps[0].Value"), TEXT(" is -3, outside -2 to 2 of the effect Warp."));

		FPerihelionScreenEffect Repeated = Of(Echo);
		Repeated.Count.Values = {9};
		TestRefusal(OfEffect(Repeated), TEXT("Effect.Count.Values[0]"), TEXT(" is 9, outside 2 to 8 of the effect Echo."));

		FPerihelionScreenEffect Unread = Of(Invert);
		Unread.Size.Values = {0.5};
		TestRefusal(OfEffect(Unread), TEXT("Effect.Size"), TEXT(" is not read by the effect Invert."));
		Unread = Of(Invert);
		Unread.Seed = 0;
		TestRefusal(OfEffect(Unread), TEXT("Effect.Seed"), TEXT(" is not read by the effect Invert."));
		Unread = Of(Invert);
		Unread.Beats = 0.0;
		TestRefusal(OfEffect(Unread), TEXT("Effect.Beats"), TEXT(" is not read by the effect Invert."));
	});

	It(TEXT("take a mask with effects that work on neither colours nor light, and an element by its id"), [this]() {
		FPerihelionScreenMask Mask;
		Mask.Effects = {Of(Warp), Of(Echo), Of(Glitch), Of(Twirl)};
		TestTaken(TEXT("A full mask"), ScreenStackRules::RefusalOf(Mask, TEXT("Mask")));

		Mask.Effects[1].Kind = Strobe;
		TestRefusal(ScreenStackRules::RefusalOf(Mask, TEXT("Mask")), TEXT("Mask.Effects[1].Kind"), TEXT(" is Strobe, which works on colours or light, and a mask has neither. It takes Pixelate, Twirl, Warp, Glitch, ZoomPulse and Echo."));

		Mask.Effects.SetNum(ScreenLimits::MostEffects + 1);
		TestRefusal(ScreenStackRules::RefusalOf(Mask, TEXT("Mask")), TEXT("Mask.Effects"), TEXT(" lists 5 effects; a mask has 4 at most."));
		TestRefusal(ScreenStackRules::RefusalOf(FPerihelionScreenDrawingElement(), TEXT("Element")), TEXT("Element"), TEXT(" gives no Id of an element."));
	});

	It(TEXT("take one to four layers of different names as a stack, and sixteen overrides of different names over it"), [this]() {
		TArray<FPerihelionScreenLayer> Layers = Many<FPerihelionScreenLayer>(ScreenLimits::MostLayers);
		TestTaken(TEXT("A full stack"), ScreenStackRules::RefusalOfStack(Layers, TEXT("Use")));
		TestRefusal(ScreenStackRules::RefusalOfStack({}, TEXT("Use")), TEXT("Use.Layers"), TEXT(" lists 0 layers; a stack has 1 to 4."));
		TestRefusal(ScreenStackRules::RefusalOfStack(Many<FPerihelionScreenLayer>(5), TEXT("Use")), TEXT("Use.Layers"), TEXT(" lists 5 layers; a stack has 1 to 4."));
		Layers[2].Name = TEXT("l0");
		TestRefusal(ScreenStackRules::RefusalOfStack(Layers, TEXT("Use")), TEXT("Use.Layers[2].Name"), TEXT(" is l0, which an entry before it has."));

		TArray<FPerihelionScreenOverride> Overrides = Many<FPerihelionScreenOverride>(ScreenLimits::MostOverrides);
		TestTaken(TEXT("As many overrides as there may be"), ScreenStackRules::RefusalOfOverrides(Overrides, TEXT("Use")));
		TestRefusal(ScreenStackRules::RefusalOfOverrides(Many<FPerihelionScreenOverride>(17), TEXT("Use")), TEXT("Use.Overrides"), TEXT(" lists 17 overrides; a use has 16 at most."));
		Overrides[1].Name = TEXT("l0");
		TestRefusal(ScreenStackRules::RefusalOfOverrides(Overrides, TEXT("Use")), TEXT("Use.Overrides[1].Name"), TEXT(" is l0, which an entry before it has."));
	});
}

#endif
