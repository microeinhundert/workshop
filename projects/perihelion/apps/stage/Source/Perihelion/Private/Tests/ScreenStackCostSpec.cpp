#include "Misc/AutomationTest.h"

#include "Stage/ScreenDrawings.h"
#include "Stage/ScreenStackCost.h"
#include "Svg/SvgBuild.h"
#include "Svg/SvgCost.h"
#include "Svg/SvgReader.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How many pictures a stack counts for that shows a drawing. What the other generators count for the guard's Specs
 * hold.
 */
BEGIN_DEFINE_SPEC(FScreenStackCostSpec, "Perihelion.ScreenStackCost", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * A drawing of so many lines that lie close to one another, which costs more the more they are.
 */
static Perihelion::FScreenDrawings::FShared Lines(const int32 Count)
{
	FString Elements;

	for (int32 Line = 0; Line < Count; ++Line)
	{
		Elements += FString::Printf(TEXT("<path fill=\"none\" stroke=\"red\" stroke-width=\".2\" d=\"M4 %.2fH60\"/>"), 31.0 + 0.1 * Line);
	}

	const auto Picture = Perihelion::SvgReader::PictureOf(FString::Printf(TEXT("<svg viewBox=\"0 0 64 64\">%s</svg>"), *Elements));

	return MakeShared<const Perihelion::FSvgDrawing>(Perihelion::SvgBuild::DrawingOf(Picture.GetValue()).StealValue());
}

/**
 * The drawings the stacks name: Few and Many.
 */
Perihelion::FScreenDrawings Drawings;

/**
 * A layer that shows a drawing.
 */
static FPerihelionScreenLayer Showing(const TCHAR* const Drawing)
{
	FPerihelionScreenLayer Layer;
	Layer.Name = TEXT("Mark");
	Layer.Generator = EPerihelionScreenGenerator::Drawing;
	Layer.Drawing = Drawing;

	return Layer;
}

/**
 * An effect of a kind and a strength.
 */
static FPerihelionScreenEffect Of(const EPerihelionScreenEffectKind Kind, const FPerihelionNumbers& Amount = {})
{
	FPerihelionScreenEffect Effect;
	Effect.Kind = Kind;
	Effect.Amount = Amount;

	return Effect;
}

/**
 * A phaser between two values.
 */
static FPerihelionNumberPhaser Between(const double First, const double Second)
{
	FPerihelionNumberPhaser Phaser;
	Phaser.Steps.SetNum(2);
	Phaser.Steps[0].Value = First;
	Phaser.Steps[1].Value = Second;

	return Phaser;
}

/**
 * How many pictures one layer counts for in a use.
 */
int32 Count(const FPerihelionScreenLayer& Layer, const FPerihelionScreenUse& Use = {}) const
{
	return Perihelion::ScreenStackCost::PicturesOf({Layer}, Use, Drawings)[0];
}

/**
 * How many the drawing named Many costs by itself in a way it is used.
 */
int32 Cost(const Perihelion::SvgCost::FUse& Use = {}) const
{
	return Perihelion::SvgCost::PicturesAt(*Drawings.Find(TEXT("Many")), Use);
}

END_DEFINE_SPEC(FScreenStackCostSpec)

void FScreenStackCostSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Drawings = {};
		Drawings.Store({TEXT("Few"), Lines(1)});
		Drawings.Store({TEXT("Many"), Lines(12)});
	});

	It(TEXT("counts a drawing by what it costs, times its echoes and the parts of its colours, and one that is not there once"), [this]() {
		FPerihelionScreenLayer Layer = Showing(TEXT("many"));
		TestTrue(TEXT("The drawing costs more than a picture"), Cost() > 1);
		TestEqual(TEXT("By itself"), Count(Layer), Cost());
		TestEqual(TEXT("A simpler one"), Count(Showing(TEXT("Few"))), SvgCost::PicturesAt(*Drawings.Find(TEXT("Few")), {}));
		TestTrue(TEXT("Which costs less"), Count(Showing(TEXT("Few"))) < Cost());
		TestEqual(TEXT("None"), Count(Showing(TEXT("Other"))), 1);

		Layer.Effects = {Of(EPerihelionScreenEffectKind::Echo), Of(EPerihelionScreenEffectKind::Split)};
		Layer.Effects[0].Count.Values = {2};
		TestEqual(TEXT("Twice in three parts"), Count(Layer), 6 * Cost());
	});

	It(TEXT("counts an outline and a glow a layer may come to have"), [this]() {
		FPerihelionScreenLayer Outlined = Showing(TEXT("Many"));
		Outlined.Outline.Phaser = Between(0.0, 2.0);
		FPerihelionScreenLayer Glowing = Showing(TEXT("Many"));
		Glowing.Glow.Swing = Between(0.0, 0.5);

		TestEqual(TEXT("An outline"), Count(Outlined), Cost({.bHasOutline = true}));
		TestEqual(TEXT("A glow"), Count(Glowing), Cost({.bHasGlow = true}));
		TestTrue(TEXT("Which costs"), Cost({.bHasGlow = true}) > Cost());
	});

	Describe(TEXT("counts an element that fades as one"), [this]() {
		/**
		 * A drawing of eight elements of two lines each, so far below one another, and one of a single line.
		 */
		const auto Crossings = [](const double Apart) {
			FString Elements = TEXT("<path id=\"single\" stroke=\"red\" d=\"M4 4H60\"/>");

			for (int32 Index = 0; Index < 8; ++Index)
			{
				Elements += FString::Printf(TEXT("<g id=\"e%d\" stroke=\"red\" transform=\"translate(0 %g)\"><path d=\"M4 0H60\"/><path d=\"M32-2V2\"/></g>"), Index, 6.0 + Apart * Index);
			}

			const auto Picture = SvgReader::PictureOf(FString::Printf(TEXT("<svg viewBox=\"0 0 64 64\">%s</svg>"), *Elements));

			return MakeShared<const FSvgDrawing>(SvgBuild::DrawingOf(Picture.GetValue()).StealValue());
		};

		/**
		 * All eight at one level.
		 */
		const auto AllAt = [](const FPerihelionNumbers& Level) {
			TArray<FPerihelionScreenDrawingElement> Elements;

			for (int32 Index = 0; Index < 8; ++Index)
			{
				FPerihelionScreenDrawingElement& Element = Elements.AddDefaulted_GetRef();
				Element.Id = FString::Printf(TEXT("e%d"), Index);
				Element.Level = Level;
			}

			return Elements;
		};

		BeforeEach([this, Crossings]() {
			Drawings.Store({TEXT("Stacked"), Crossings(0.0)});
			Drawings.Store({TEXT("Apart"), Crossings(7.0)});
		});

		It(TEXT("as one more surface, by the most it may come to"), [this, AllAt]() {
			FPerihelionScreenLayer Layer = Showing(TEXT("Stacked"));
			const int32 Whole = Count(Layer);
			FPerihelionNumbers Level;
			Level.Values = {0.5};
			Layer.Elements = AllAt(Level);
			const int32 Dimmed = Count(Layer);
			TestTrue(FString::Printf(TEXT("Eight in one place: %d pictures, and %d whole"), Dimmed, Whole), Dimmed >= Whole + 2);

			FPerihelionNumbers Pulsing;
			Pulsing.Phaser = Between(1.0, 0.0);
			Layer.Elements = AllAt(Pulsing);
			TestEqual(TEXT("In a phaser that begins whole"), Count(Layer), Dimmed);

			FPerihelionNumbers Swinging;
			Swinging.Swing = Between(0.0, -0.2);
			Layer.Elements = AllAt(Swinging);
			TestEqual(TEXT("In a swing below the whole"), Count(Layer), Dimmed);
		});

		It(TEXT("and none that stays whole, has a single part or is not there"), [this, AllAt]() {
			FPerihelionScreenLayer Layer = Showing(TEXT("Stacked"));
			const int32 Whole = Count(Layer);
			FPerihelionNumbers Level;
			Level.Values = {1.0};
			Layer.Elements = AllAt(Level);
			TestEqual(TEXT("At their full level"), Count(Layer), Whole);

			Level.Values = {0.5};
			Layer.Elements = AllAt(Level);

			for (FPerihelionScreenDrawingElement& Element : Layer.Elements)
			{
				Element.Id = Element.Id.Equals(TEXT("e0")) ? TEXT("single") : TEXT("E1");
			}

			TestEqual(TEXT("A single line, and others the drawing does not have"), Count(Layer), Whole);
		});

		It(TEXT("once for those that lie apart"), [this, AllAt]() {
			FPerihelionScreenLayer Layer = Showing(TEXT("Apart"));
			const int32 Whole = Count(Layer);
			FPerihelionNumbers Level;
			Level.Values = {0.5};
			Layer.Elements = AllAt(Level);
			TestTrue(FString::Printf(TEXT("%d pictures, and %d whole"), Count(Layer), Whole), Count(Layer) <= Whole + 1);
		});

		It(TEXT("of an override in place of the layer's"), [this, AllAt]() {
			FPerihelionScreenLayer Layer = Showing(TEXT("Stacked"));
			const int32 Whole = Count(Layer);
			FPerihelionNumbers Level;
			Level.Values = {0.5};
			FPerihelionScreenUse Use;
			Use.Overrides.AddDefaulted_GetRef().Name = Layer.Name;
			Use.Overrides[0].Elements = AllAt(Level);
			const int32 Dimmed = Count(Layer, Use);
			TestTrue(TEXT("Its own count"), Dimmed > Whole);

			Layer.Elements = AllAt(Level);
			Level.Values = {1.0};
			Use.Overrides[0].Elements = AllAt(Level);
			TestEqual(TEXT("The layer's no longer"), Count(Layer, Use), Whole);
		});
	});

	It(TEXT("counts what moves an effect by the most it reaches"), [this]() {
		/**
		 * What the drawing costs in a warp of a strength, whole, of a size.
		 */
		const auto Warped = [this](const double Amount, const double Size) {
			const FScreenEffect Effects[] = {{.Kind = EScreenEffect::Warp, .Wet = 1.0, .Amount = Amount, .Size = Size}};

			return Cost({.Effects = Effects});
		};

		FPerihelionNumbers Amount;
		Amount.Phaser = Between(0.1, 1.5);
		FPerihelionScreenLayer Layer = Showing(TEXT("Many"));
		Layer.Effects = {Of(EPerihelionScreenEffectKind::Warp, Amount)};
		Layer.Effects[0].Wet = FPerihelionNumbers::Hard(1.0);
		Layer.Effects[0].Size.Phaser = Between(1.0, 0.25);
		TestEqual(TEXT("A phaser's highest step, in its shortest waves"), Count(Layer), Warped(1.5, 0.25));
		TestTrue(TEXT("Which costs more than its lowest"), Warped(1.5, 0.25) > Warped(0.1, 1.0));

		Layer.Effects[0].Amount = FPerihelionNumbers::Hard(0.5);
		Layer.Effects[0].Amount.Swing = Between(-0.4, 0.4);
		TestEqual(TEXT("A swing's most"), Count(Layer), Warped(0.9, 0.25));

		// It is held to the range of its field, which a command's sum is as well.
		Layer.Effects[0].Amount.Swing = Between(0.0, 4.0);
		TestEqual(TEXT("At the end of the range"), Count(Layer), Warped(2.0, 0.25));
	});

	It(TEXT("counts a drawing without its blocks where they can go"), [this]() {
		FPerihelionScreenLayer Layer = Showing(TEXT("Many"));
		Layer.Effects = {Of(EPerihelionScreenEffectKind::Pixelate), Of(EPerihelionScreenEffectKind::Twirl, FPerihelionNumbers::Hard(720.0))};
		Layer.Effects[0].Wet = FPerihelionNumbers::Hard(1.0);
		Layer.Effects[1].Wet = FPerihelionNumbers::Hard(1.0);
		const int32 InBlocks = Count(Layer);
		Layer.Effects[0].Wet.Phaser = Between(0.0, 1.0);
		Layer.Effects[0].Wet.Values.Reset();
		const FScreenEffect Twirl[] = {{.Kind = EScreenEffect::Twirl, .Wet = 1.0, .Amount = 720.0}};

		TestEqual(TEXT("The twirl alone"), Count(Layer), Cost({.Effects = Twirl}));
		TestTrue(TEXT("Which costs more"), Count(Layer) > InBlocks);
	});

	It(TEXT("counts a drawing's size only where it stands several times"), [this]() {
		FPerihelionScreenLayer Layer = Showing(TEXT("Many"));
		Layer.Scale = FPerihelionNumbers::Hard(0.5);
		TestEqual(TEXT("Once"), Count(Layer), Cost());
		Layer.RepeatUp.Values = {2};
		TestEqual(TEXT("Twice"), Count(Layer), Cost({.Scale = 0.25}));
		Layer.Stretch = FPerihelionNumbers::Hard(0.5);
		TestEqual(TEXT("And narrow"), Count(Layer), Cost({.Scale = 0.125}));
	});

	It(TEXT("lays an override over the layer it names, as the desk does"), [this]() {
		FPerihelionScreenLayer Layer = Showing(TEXT("Few"));
		Layer.RepeatUp.Values = {2};
		Layer.Scale = FPerihelionNumbers::Hard(1.0);
		FPerihelionScreenUse Use;
		FPerihelionScreenOverride& Override = Use.Overrides.AddDefaulted_GetRef();
		Override.Name = TEXT("MARK");
		Override.Drawing = TEXT("Many");
		TestEqual(TEXT("Its drawing"), Count(Layer, Use), Cost({.Scale = 0.5}));
		Override.Scale.Swing = Between(-0.5, 0.0);
		TestEqual(TEXT("Its swing about the layer's value"), Count(Layer, Use), Cost({.Scale = 0.25}));
		Override.Scale = FPerihelionNumbers::Hard(2.0);
		TestEqual(TEXT("Its value"), Count(Layer, Use), Cost());
	});

	It(TEXT("counts a drawing that each panel shows whole by how coarse the panels are"), [this]() {
		FPerihelionScreenUse Use;
		Use.Frame = EPerihelionScreenFrame::Panel;
		Use.Surfaces = EPerihelionScreenSurfaces::Wall;
		TestEqual(TEXT("The wall is as fine as the canvas"), Count(Showing(TEXT("Many")), Use), Cost());
		Use.Surfaces = EPerihelionScreenSurfaces::Rails;
		const int32 Rails = Count(Showing(TEXT("Many")), Use);
		TestTrue(TEXT("The rails are coarser"), Rails > Cost());
		Use.Surfaces = EPerihelionScreenSurfaces::All;
		const int32 All = Count(Showing(TEXT("Many")), Use);
		TestTrue(TEXT("All of them lie between"), All > Cost() && All < Rails);
	});
}

#endif
