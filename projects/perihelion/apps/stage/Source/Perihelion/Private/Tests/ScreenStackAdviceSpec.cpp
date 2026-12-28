#include "Misc/AutomationTest.h"

#include "Stage/ScreenDrawings.h"
#include "Stage/ScreenStackAdvice.h"
#include "Svg/SvgBuild.h"
#include "Svg/SvgReader.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the answer to a stack that draws too much tells to take out of it.
 */
BEGIN_DEFINE_SPEC(FScreenStackAdviceSpec, "Perihelion.ScreenStackAdvice", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The drawings the layers and masks name: Star, five elements over each other, of two lines each, and a surface, and
 * Plates, twelve surfaces with their edges close to one another.
 */
Perihelion::FScreenDrawings Drawings;

/**
 * A drawing of some elements in a view box of 64 by 64.
 */
static Perihelion::FScreenDrawings::FShared DrawingOf(const FString& Elements)
{
	const auto Picture = Perihelion::SvgReader::PictureOf(FString::Printf(TEXT("<svg viewBox=\"0 0 64 64\">%s</svg>"), *Elements));

	return MakeShared<const Perihelion::FSvgDrawing>(Perihelion::SvgBuild::DrawingOf(Picture.GetValue()).StealValue());
}

/**
 * A layer of a name that shows it.
 */
static FPerihelionScreenLayer Showing(const TCHAR* const Name)
{
	FPerihelionScreenLayer Layer;
	Layer.Name = Name;
	Layer.Generator = EPerihelionScreenGenerator::Drawing;
	Layer.Drawing = TEXT("Star");

	return Layer;
}

/**
 * Effects of some kinds.
 */
static TArray<FPerihelionScreenEffect> Of(const TConstArrayView<EPerihelionScreenEffectKind> Kinds)
{
	TArray<FPerihelionScreenEffect> Effects;

	for (const EPerihelionScreenEffectKind Kind : Kinds)
	{
		Effects.AddDefaulted_GetRef().Kind = Kind;
	}

	return Effects;
}

/**
 * The advice on a stack in a use.
 */
FString Advice(const TConstArrayView<FPerihelionScreenLayer> Stack, const FPerihelionScreenUse& Use = {}) const
{
	return Perihelion::ScreenStackAdvice::WaysToLess(Stack, Use, Drawings);
}

END_DEFINE_SPEC(FScreenStackAdviceSpec)

void FScreenStackAdviceSpec::Define()
{
	using namespace Perihelion;
	using enum EPerihelionScreenEffectKind;

	BeforeEach([this]() {
		FString Star;
		FString Plates;

		for (int32 Index = 0; Index < 5; ++Index)
		{
			Star += FString::Printf(TEXT("<g id=\"e%d\" stroke=\"red\"><path d=\"M4 32H60\"/><path d=\"M32 4V60\"/></g>"), Index);
		}

		for (int32 Index = 0; Index < 12; ++Index)
		{
			Plates += FString::Printf(TEXT("<rect x=\"4\" y=\"%.2f\" width=\"56\" height=\"20\"/>"), 20.0 + 0.1 * Index);
		}

		Drawings = {};
		Drawings.Store({TEXT("Star"), DrawingOf(Star + TEXT("<rect id=\"ground\" width=\"64\" height=\"64\"/>"))});
		Drawings.Store({TEXT("Plates"), DrawingOf(Plates)});
	});

	It(TEXT("names the glow, the outline and the dimmed elements of a drawing"), [this]() {
		FPerihelionScreenLayer Layer = Showing(TEXT("Mark"));
		Layer.Glow.Values = {0.5};
		TestEqual(TEXT("The glow"), Advice({Layer}), FString(TEXT("Take out the Glow of Mark, or have Mark show a simpler drawing.")));

		Layer.Outline.Values = {2.0};

		for (int32 Index = 0; Index < 5; ++Index)
		{
			FPerihelionScreenDrawingElement& Element = Layer.Elements.AddDefaulted_GetRef();
			Element.Id = FString::Printf(TEXT("e%d"), Index);
			Element.Level.Values = {0.5};
		}

		TestEqual(TEXT("All three"), Advice({Layer}), FString(TEXT("Take out the Glow, the Outline or the Level of the elements of Mark, or have Mark show a simpler drawing.")));
	});

	It(TEXT("names nothing that leaves the stack as dear"), [this]() {
		FPerihelionScreenLayer Layer = Showing(TEXT("Mark"));
		Layer.Glow.Values = {0.0};
		Layer.Scale.Values = {0.5};
		Layer.Effects = Of({Invert, Echo});
		Layer.Effects[1].Count.Values = {1};
		// A single surface dims as it is drawn.
		FPerihelionScreenDrawingElement& Element = Layer.Elements.AddDefaulted_GetRef();
		Element.Id = TEXT("ground");
		Element.Level.Values = {0.5};
		TestEqual(TEXT("The advice"), Advice({Layer}), FString(TEXT("Have Mark show a simpler drawing.")));
	});

	It(TEXT("names the effects that draw it more often or bend it, and a split and a glitch together"), [this]() {
		FPerihelionScreenLayer Layer = Showing(TEXT("Mark"));
		Layer.Effects = Of({Twirl, Echo, Split});
		Layer.Effects[0].Amount.Values = {720.0};
		Layer.Effects[0].Wet.Values = {1.0};
		TestEqual(TEXT("Three"), Advice({Layer}), FString(TEXT("Take out the Twirl, the Echo or the Split of Mark, or have Mark show a simpler drawing.")));

		// Either of them parts the colours, so to take out one alone saves nothing.
		Layer.Effects = Of({Split, Glitch, Glitch});
		TestEqual(TEXT("Both"), Advice({Layer}), FString(TEXT("Take out the Split and the Glitch of Mark, or have Mark show a simpler drawing.")));
	});

	It(TEXT("names the Posterise that asks for a layer three times"), [this]() {
		FPerihelionScreenLayer Layer = Showing(TEXT("Mark"));
		Layer.Effects = Of({Echo, Posterise});
		TestEqual(TEXT("The advice"), Advice({Layer}), FString(TEXT("Take out the Posterise or the Echo of Mark, or have Mark show a simpler drawing.")));

		// Each of the two is enough to ask for it three times.
		Layer.Effects = Of({Posterise, Invert, Posterise});
		TestEqual(TEXT("Two of them, taken out together"), Advice({Layer}), FString(TEXT("Take out the Posterise of Mark, or have Mark show a simpler drawing.")));
	});

	It(TEXT("names the repeats of a drawing and what makes the repeated one small"), [this]() {
		FPerihelionScreenLayer Layer = Showing(TEXT("Mark"));
		Layer.RepeatUp.Values = {4};
		Layer.Scale.Values = {0.25};
		TestEqual(TEXT("The advice"), Advice({Layer}), FString(TEXT("Take out the Scale or the RepeatUp of Mark, or have Mark show a simpler drawing.")));
	});

	It(TEXT("goes through every layer, and has a whole one taken out where there are others"), [this]() {
		FPerihelionScreenLayer Glowing = Showing(TEXT("Mark"));
		Glowing.Glow.Values = {0.5};
		FPerihelionScreenLayer Smoke;
		Smoke.Name = TEXT("Haze");
		Smoke.Generator = EPerihelionScreenGenerator::Smoke;
		Smoke.Glow.Values = {0.5};
		Smoke.Effects = Of({Echo});
		TestEqual(TEXT("Two"), Advice({Glowing, Smoke}), FString(TEXT("Take out the Glow of Mark, the Echo of Haze or a layer, or have Mark show a simpler drawing.")));
		TestEqual(TEXT("Two drawings"), Advice({Showing(TEXT("Mark")), Showing(TEXT("Sign"))}), FString(TEXT("Take out a layer, or have Mark or Sign show a simpler drawing.")));
	});

	It(TEXT("names a layer's mask, and what to take out of it"), [this]() {
		FPerihelionScreenLayer Layer;
		Layer.Name = TEXT("Haze");
		Layer.Generator = EPerihelionScreenGenerator::Smoke;
		Layer.Mask.Drawing = TEXT("Star");
		TestEqual(TEXT("The mask alone"), Advice({Layer}), FString(TEXT("Take out the Mask of Haze, or have the Mask of Haze show a simpler drawing.")));

		Layer.Mask.Drawing = TEXT("Plates");
		Layer.Mask.Outline.Values = {2.0};
		Layer.Mask.Effects = Of({Glitch, Echo});
		Layer.Mask.Effects[0].Amount.Values = {0.0};
		TestEqual(TEXT("Its fields"), Advice({Layer}), FString(TEXT("Take out the Mask, the Echo of the Mask or the Outline of the Mask of Haze, or have the Mask of Haze show a simpler drawing.")));

		FPerihelionScreenUse Use;
		FPerihelionScreenOverride& Override = Use.Overrides.AddDefaulted_GetRef();
		Override.Name = TEXT("haze");
		Override.Mask.Drawing = TEXT("Star");
		Layer.Mask = {};
		TestEqual(TEXT("An override's, beside a drawing"), Advice({Showing(TEXT("Mark")), Layer}, Use), FString(TEXT("Take out the Mask of Haze or a layer, or have Mark or the Mask of Haze show a simpler drawing.")));
	});

	It(TEXT("reads the overrides of the use"), [this]() {
		FPerihelionScreenLayer Layer = Showing(TEXT("Mark"));
		Layer.Effects = Of({Split});
		FPerihelionScreenUse Use;
		FPerihelionScreenOverride& Override = Use.Overrides.AddDefaulted_GetRef();
		Override.Name = TEXT("MARK");
		Override.Glow.Values = {0.5};
		Override.Effects = Of({Echo});
		Override.Effects[0].Count.Values = {8};
		TestEqual(TEXT("What it adds and what it leaves"), Advice({Layer}, Use), FString(TEXT("Take out the Echo or the Glow of Mark, or have Mark show a simpler drawing.")));
	});

	It(TEXT("has a use laid out on the canvas where its panels are coarser"), [this]() {
		FPerihelionScreenUse Use;
		Use.Frame = EPerihelionScreenFrame::Panel;
		Use.Surfaces = EPerihelionScreenSurfaces::Rails;
		TestEqual(TEXT("On the rails"), Advice({Showing(TEXT("Mark"))}, Use), FString(TEXT("Lay the use out on the Canvas, or have Mark show a simpler drawing.")));
		Use.Surfaces = EPerihelionScreenSurfaces::Wall;
		TestEqual(TEXT("On the wall, which is as fine"), Advice({Showing(TEXT("Mark"))}, Use), FString(TEXT("Have Mark show a simpler drawing.")));
	});
}

#endif
