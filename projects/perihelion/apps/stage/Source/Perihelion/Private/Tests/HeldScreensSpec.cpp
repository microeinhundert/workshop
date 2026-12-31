#include "Misc/AutomationTest.h"

#include "Score.h"
#include "Screens/ScreenLight.h"
#include "Screens/ScreenMoment.h"
#include "Stage/HeldScreens.h"
#include "Svg/SvgBuild.h"
#include "Svg/SvgReader.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the programmer holds on the LED panels: presets that stay live, cycles
 * that carry on through a change, and crossings that follow from the beat alone.
 */
BEGIN_DEFINE_SPEC(FHeldScreensSpec, "Perihelion.HeldScreens", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The colour presets the pictures ask.
 */
Perihelion::FColorPresets Colors;

/**
 * The screen presets.
 */
Perihelion::FScreenPresets Presets;

/**
 * The drawings: one named Logo.
 */
Perihelion::FScreenDrawings Drawings;

/**
 * The pictures.
 */
Perihelion::FHeldScreens Screens;

/**
 * A layer of rings of so many beats.
 */
static FPerihelionScreenLayer Rings(const double Beats)
{
	FPerihelionScreenLayer Layer;
	Layer.Name = TEXT("Rings");
	Layer.Generator = EPerihelionScreenGenerator::Rings;
	Layer.Beats = Beats;

	return Layer;
}

/**
 * A preset named Look of one layer.
 */
static FPerihelionScreenPreset Look(const FPerihelionScreenLayer& Layer)
{
	FPerihelionScreenPreset Preset;
	Preset.Name = TEXT("Look");
	Preset.Layers = {Layer};

	return Preset;
}

/**
 * A use of the preset named Look on some panels, which crosses in over so many beats, or cuts for none.
 */
static FPerihelionScreenUse UseOf(const EPerihelionScreenSurfaces Surfaces, const double CrossingBeats = 0.0)
{
	FPerihelionScreenUse Use;
	Use.Surfaces = Surfaces;
	Use.Preset = TEXT("look");
	Use.Crossing.Kind = CrossingBeats > 0.0 ? EPerihelionScreenCrossingKind::Cross : EPerihelionScreenCrossingKind::Cut;
	Use.Crossing.Beats = CrossingBeats;

	return Use;
}

/**
 * The pictures at a beat.
 */
TArray<Perihelion::FScreenUse> At(const double Beat) const
{
	return Screens.At({.Presets = Colors, .Palette = {}, .Beat = Beat}, {FLinearColor::Blue, FLinearColor::Red}, Drawings);
}

/**
 * A layer that shows the drawing named Logo.
 */
static FPerihelionScreenLayer LogoLayer()
{
	FPerihelionScreenLayer Layer;
	Layer.Name = TEXT("Mark");
	Layer.Generator = EPerihelionScreenGenerator::Drawing;
	Layer.Drawing = TEXT("logo");

	return Layer;
}

/**
 * Numbers that move from the second to the first and back every two beats, from the second at the show's first beat.
 */
static FPerihelionNumbers Between(const double First, const double Second)
{
	FPerihelionNumbers Moving;
	Moving.Phaser.Beats = 2.0;
	Moving.Phaser.Steps.SetNum(2);
	Moving.Phaser.Steps[0].Value = First;
	Moving.Phaser.Steps[1].Value = Second;

	return Moving;
}

/**
 * How many places across and up a face are looked at.
 */
static constexpr int32 Places = 24;

/**
 * The colours the first layer of the picture on top gives at a beat, place by place.
 */
TArray<FLinearColor> ColorsAt(const double Beat) const
{
	using namespace Perihelion;

	ScreenText::FStageFaceMap Face{};
	Face.Right = ScreenText::float2(1.0, 0.0);
	Face.Up = ScreenText::float2(0.0, 1.0);
	Face.Footprint = 2.0f / Places;
	Face.Aspect = 1.0f;
	Face.PanelCount = 1;
	const TArray<FScreenLayerDrawing> Drawn = {ScreenMoment::LayerAt(At(Beat).Last().Layers[0], Beat)};
	TArray<FLinearColor> Given;

	for (int32 Place = 0; Place < Places * Places; ++Place)
	{
		const FIntPoint Cell(Place % Places, Place / Places);
		Given.Add(ScreenLight::ColorAt(Drawn, Face, 2.0 * (FVector2D(Cell) + 0.5) / Places - FVector2D::UnitVector));
	}

	return Given;
}

/**
 * Has the wall show the preset named Look with one layer from the show's first beat on.
 */
void Show(const FPerihelionScreenLayer& Layer)
{
	Presets.Store(Look(Layer));
	Screens = Perihelion::FHeldScreens();
	Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall)}}, Presets, 0.0);
}

/**
 * The mask of a layer at a beat, one without a drawing where it has none.
 */
Perihelion::FScreenLayer MaskAt(const FPerihelionScreenLayer& Layer, const double Beat)
{
	Show(Layer);
	const TArray<Perihelion::FScreenLayer> Mask = At(Beat).Last().Layers[0].Mask;
	TestEqual(TEXT("Masks"), Mask.Num(), 1);

	return Mask.IsEmpty() ? Perihelion::FScreenLayer() : Mask[0];
}

/**
 * How many cycles the first layer of the picture on top has run at a beat.
 */
double CyclesAt(const double Beat) const
{
	const Perihelion::FScreenLayer Layer = At(Beat).Last().Layers[0];

	return (Layer.Beats > 0.0 ? Beat / Layer.Beats : 0.0) + Layer.Phase / 360.0;
}

END_DEFINE_SPEC(FHeldScreensSpec)

void FHeldScreensSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		Colors = {};
		Presets = {};
		Screens = Perihelion::FHeldScreens();
		Presets.Store(Look(Rings(4.0)));
		Drawings = {};
		Drawings.Store({TEXT("Logo"), MakeShared<const FSvgDrawing>()});
	});

	Describe(TEXT("a drawing"), [this]() {
		It(TEXT("shows with every parameter a layer gives it, and as its file has it with none"), [this]() {
			Show(LogoLayer());
			const FScreenLayer Bare = At(0.0)[0].Layers[0];
			TestTrue(TEXT("The one stored"), Bare.Drawing == Drawings.Find(TEXT("Logo")));
			TestTrue(TEXT("As the file has it"), Bare.DrawingLook == FScreenDrawingLook());

			FPerihelionScreenLayer Layer = LogoLayer();
			Layer.Paint = EPerihelionScreenDrawingPaint::Luminance;
			Layer.Draw = FPerihelionNumbers::Hard(0.1);
			Layer.DrawOrder = EPerihelionScreenDrawOrder::InTurn;
			Layer.Trace = FPerihelionNumbers::Hard(0.2);
			Layer.Outline = FPerihelionNumbers::Hard(3.0);
			Layer.Fill = FPerihelionNumbers::Hard(0.4);
			Layer.Reveal = FPerihelionNumbers::Hard(0.5);
			Layer.RevealKind = EPerihelionScreenReveal::FromCentre;
			Layer.RevealAngle = FPerihelionNumbers::Hard(60.0);
			Show(Layer);
			FScreenDrawingLook Asked;
			Asked.Paint = EScreenDrawingPaint::Luminance;
			Asked.Draw = 0.1;
			Asked.DrawOrder = EScreenDrawOrder::InTurn;
			Asked.Trace = 0.2;
			Asked.Outline = 3.0;
			Asked.Fill = 0.4;
			Asked.Reveal = 0.5;
			Asked.RevealKind = EScreenReveal::FromCentre;
			Asked.RevealAngle = 60.0;
			TestTrue(TEXT("As asked for"), At(0.0)[0].Layers[0].DrawingLook == Asked);
		});

		It(TEXT("moves with a phaser and swings about what is set"), [this]() {
			FPerihelionScreenLayer Layer = LogoLayer();
			Layer.Draw = Between(0.2, 0.8);
			Layer.Reveal = FPerihelionNumbers::Hard(0.5);
			Layer.Reveal.Swing = Between(-0.2, 0.2).Phaser;
			Show(Layer);
			const FScreenDrawingLook First = At(0.0)[0].Layers[0].DrawingLook;
			const FScreenDrawingLook Second = At(1.0)[0].Layers[0].DrawingLook;

			TestNotEqual(TEXT("Through a phaser"), First.Draw, Second.Draw);
			TestNotEqual(TEXT("Through a swing"), First.Reveal, Second.Reveal);
			TestEqual(TEXT("About what is set"), First.Reveal + Second.Reveal, 1.0, 1e-9);
		});

		It(TEXT("changes single elements, whose colours follow a preset and keep a removed one's"), [this]() {
			FPerihelionColorPreset Green;
			Green.Name = TEXT("Green");
			Green.Color.Take(FLinearColor::Green);
			Colors.Store(Green);
			FPerihelionScreenLayer Layer = LogoLayer();
			Layer.Draw = FPerihelionNumbers::Hard(0.6);
			FPerihelionScreenDrawingElement& Coloured = Layer.Elements.AddDefaulted_GetRef();
			Coloured.Id = TEXT("Wave");
			Coloured.Color = FPerihelionColor::Following(TEXT("Green"));
			Coloured.Level = Between(0.0, 1.0);
			FPerihelionScreenDrawingElement& Swinging = Layer.Elements.AddDefaulted_GetRef();
			Swinging.Id = TEXT("Text");
			Swinging.Draw.Swing = Between(0.0, 0.1).Phaser;
			Show(Layer);
			const TArray<FScreenDrawingElement> Elements = At(0.0)[0].Layers[0].DrawingLook.Elements;

			if (TestEqual(TEXT("Both"), Elements.Num(), 2))
			{
				TestEqual(TEXT("The first's id"), Elements[0].Id, FString(TEXT("Wave")));
				TestTrue(TEXT("Its colour"), Elements[0].Color && Elements[0].Color->Equals(FLinearColor::Green));
				TestNotEqual(TEXT("Its level moves"), Elements[0].Level, At(1.0)[0].Layers[0].DrawingLook.Elements[0].Level);
				TestFalse(TEXT("Its lines go with the layer's"), Elements[0].Draw.IsSet());
				TestFalse(TEXT("The second has its own colour"), Elements[1].Color.IsSet());
				TestTrue(TEXT("Its lines swing from where the layer's are"), Elements[1].Draw && FMath::IsNearlyEqual(*Elements[1].Draw, 0.7, 1e-9));
			}

			Screens.Harden(Green);
			Colors.Remove(TEXT("Green"));
			TestTrue(TEXT("The removed preset's"), At(1.0)[0].Layers[0].DrawingLook.Elements[0].Color->Equals(FLinearColor::Green));
		});

		It(TEXT("takes the drawing, the parameters and the elements of an override in place of the layer's"), [this]() {
			const TSharedRef<const FSvgDrawing> Other = MakeShared<const FSvgDrawing>();
			Drawings.Store({TEXT("Other"), Other});
			FPerihelionScreenLayer Layer = LogoLayer();
			Layer.Fill = FPerihelionNumbers::Hard(0.4);
			Layer.Elements.AddDefaulted_GetRef().Id = TEXT("Wave");
			Presets.Store(Look(Layer));
			FPerihelionScreenOverride Override;
			Override.Name = TEXT("mark");
			Override.Drawing = TEXT("OTHER");
			Override.Outline = FPerihelionNumbers::Hard(2.0);
			Override.Elements.AddDefaulted_GetRef().Id = TEXT("Text");
			FPerihelionScreenUse Use = UseOf(EPerihelionScreenSurfaces::Wall);
			Use.Overrides = {Override};
			Screens.Hold({{Use}}, Presets, 0.0);
			const FScreenLayer Shown = At(0.0)[0].Layers[0];

			TestTrue(TEXT("The drawing"), Shown.Drawing == Other);
			TestEqual(TEXT("What it sets"), Shown.DrawingLook.Outline, 2.0);
			TestEqual(TEXT("What it leaves"), Shown.DrawingLook.Fill, 0.4);

			if (TestEqual(TEXT("Its elements alone"), Shown.DrawingLook.Elements.Num(), 1))
			{
				TestEqual(TEXT("By their id"), Shown.DrawingLook.Elements[0].Id, FString(TEXT("Text")));
			}
		});

		It(TEXT("tells an echo where the layer was at each picture before, and nothing of a layer that stands"), [this]() {
			FPerihelionScreenLayer Layer = LogoLayer();
			Layer.Beats = 4.0;
			FPerihelionScreenEffect& Echo = Layer.Effects.AddDefaulted_GetRef();
			Echo.Kind = EPerihelionScreenEffectKind::Echo;
			Echo.Count = FPerihelionCounts::Hard(3);
			Echo.Size = FPerihelionNumbers::Hard(0.125);
			Show(Layer);
			TestTrue(TEXT("It stands"), At(1.0)[0].Layers[0].DrawingBefore.IsEmpty());

			Layer.PositionAcross = Between(-0.5, 0.5);
			Show(Layer);
			const TArray<FScreenDrawingMoment> Earlier = At(1.25)[0].Layers[0].DrawingBefore;

			if (TestEqual(TEXT("The pictures before"), Earlier.Num(), 2))
			{
				TestEqual(TEXT("Half a beat before"), Earlier[0].Place.Position.X, At(0.75)[0].Layers[0].Position.X, 1e-9);
				TestEqual(TEXT("A beat before"), Earlier[1].Place.Position.X, At(0.25)[0].Layers[0].Position.X, 1e-9);
				TestNotEqual(TEXT("Which is another place"), Earlier[1].Place.Position.X, At(1.25)[0].Layers[0].Position.X);
			}

			Layer.PositionAcross = {};
			Layer.Level = Between(0.2, 1.0);
			Show(Layer);
			TestTrue(TEXT("Its level alone moves, which every picture has as it is now"), At(1.25)[0].Layers[0].DrawingBefore.IsEmpty());

			Layer.Effects.Reset();
			Show(Layer);
			TestTrue(TEXT("No echo"), At(1.25)[0].Layers[0].DrawingBefore.IsEmpty());
		});

		It(TEXT("shows each picture of an echo with the layer's look of its own moment, whatever of it moves"), [this]() {
			auto Picture = SvgReader::PictureOf(TEXT("<svg viewBox=\"0 0 24 24\"><rect id=\"box\" fill=\"red\" x=\"3\" y=\"3\" width=\"8\" height=\"18\"/><path id=\"line\" fill=\"none\" stroke=\"#0f0\" stroke-width=\"3\" d=\"M14 4V20H22\"/></svg>"));
			Drawings.Store({TEXT("Logo"), MakeShared<const FSvgDrawing>(SvgBuild::DrawingOf(Picture.GetValue()).StealValue())});
			FPerihelionScreenLayer Plain = LogoLayer();
			Plain.Beats = 4.0;
			Plain.Glow = FPerihelionNumbers::Hard(0.0);
			using FAsked = FPerihelionScreenLayerParameters;
			const TTuple<const TCHAR*, FPerihelionNumbers FAsked::*, FPerihelionNumbers> Moving[] = {
				{TEXT("Draw"), &FAsked::Draw, Between(0.1, 0.9)},
				{TEXT("Trace"), &FAsked::Trace, Between(0.1, 0.6)},
				{TEXT("Outline"), &FAsked::Outline, Between(0.0, 4.0)},
				{TEXT("Fill"), &FAsked::Fill, Between(0.0, 1.0)},
				{TEXT("Reveal"), &FAsked::Reveal, Between(0.0, 1.0)},
				{TEXT("RevealAngle"), &FAsked::RevealAngle, Between(0.0, 180.0)},
				{TEXT("PositionAcross"), &FAsked::PositionAcross, Between(-0.5, 0.5)},
			};
			/**
			 * Holds what an echo shows against the pictures of the moments it goes back to.
			 */
			const auto TestEchoes = [this](const FString& What, const FPerihelionScreenLayer& Layer) {
				// Everything that moves is at its least here, so what an echo keeps of the moments before shows.
				constexpr double Beat = 1.0;
				Show(Layer);
				TArray<FLinearColor> Expected = ColorsAt(Beat);
				const TArray<FLinearColor> Now = Expected;

				for (int32 Before = 1; Before < 3; ++Before)
				{
					const TArray<FLinearColor> Earlier = ColorsAt(Beat - 0.5 * Before);

					for (int32 Place = 0; Place < Expected.Num(); ++Place)
					{
						const FLinearColor Kept = static_cast<float>(FMath::Pow(0.5, Before)) * Earlier[Place];
						Expected[Place] = FLinearColor(FMath::Max(Expected[Place].R, Kept.R), FMath::Max(Expected[Place].G, Kept.G), FMath::Max(Expected[Place].B, Kept.B));
					}
				}

				FPerihelionScreenLayer Echoing = Layer;
				FPerihelionScreenEffect& Echo = Echoing.Effects.AddDefaulted_GetRef();
				Echo.Kind = EPerihelionScreenEffectKind::Echo;
				Echo.Count = FPerihelionCounts::Hard(3);
				Echo.Size = FPerihelionNumbers::Hard(0.125);
				Echo.Amount = FPerihelionNumbers::Hard(0.5);
				Show(Echoing);
				const TArray<FLinearColor> Shown = ColorsAt(Beat);
				double Wrong = 0.0;
				double Added = 0.0;

				for (int32 Place = 0; Place < Shown.Num(); ++Place)
				{
					Wrong = FMath::Max(Wrong, static_cast<double>(FMath::Max(FMath::Abs(Shown[Place].R - Expected[Place].R), FMath::Abs(Shown[Place].G - Expected[Place].G))));
					Added = FMath::Max(Added, static_cast<double>(FMath::Max(Expected[Place].R - Now[Place].R, Expected[Place].G - Now[Place].G)));
				}

				TestTrue(FString::Printf(TEXT("%s: the moments before add %.3f"), *What, Added), Added > 0.1);
				TestTrue(FString::Printf(TEXT("%s: the echo differs from them by %.4f"), *What, Wrong), Wrong < 0.001);
			};

			for (const auto& [What, Channel, Numbers] : Moving)
			{
				FPerihelionScreenLayer Layer = Plain;
				Layer.*Channel = Numbers;

				if (Channel == &FAsked::Outline)
				{
					// Where the surface is full its outline adds nothing.
					Layer.Fill = FPerihelionNumbers::Hard(0.2);
				}

				if (Channel == &FAsked::RevealAngle)
				{
					// Half is hidden, so the angle shows.
					Layer.Reveal = FPerihelionNumbers::Hard(0.5);
				}

				TestEchoes(What, Layer);
			}

			FPerihelionScreenLayer Dimming = Plain;
			FPerihelionScreenDrawingElement& Box = Dimming.Elements.AddDefaulted_GetRef();
			Box.Id = TEXT("box");
			Box.Level = Between(0.0, 1.0);
			TestEchoes(TEXT("an element's Level"), Dimming);
			FPerihelionScreenLayer Drawing = Plain;
			FPerihelionScreenDrawingElement& Line = Drawing.Elements.AddDefaulted_GetRef();
			Line.Id = TEXT("line");
			Line.Draw = Between(0.1, 0.9);
			TestEchoes(TEXT("an element's Draw"), Drawing);
		});

		It(TEXT("runs with the show's beat only where something of it moves"), [this]() {
			FPerihelionScreenLayer Layer = LogoLayer();
			Show(Layer);
			TestTrue(TEXT("Its lines are whole"), Screens.PanelsChangingFrom(1.0).IsEmpty());
			Layer.Trace = FPerihelionNumbers::Hard(0.3);
			Show(Layer);
			TestFalse(TEXT("A light runs along them"), Screens.PanelsChangingFrom(1.0).IsEmpty());
			Layer.Trace = {};
			Layer.Elements.AddDefaulted_GetRef().Level = Between(0.0, 1.0);
			Show(Layer);
			TestFalse(TEXT("An element moves"), Screens.PanelsChangingFrom(1.0).IsEmpty());
		});

		It(TEXT("is named by a use's own layers and its overrides, not by a preset it shows"), [this]() {
			Show(LogoLayer());
			TestFalse(TEXT("By the preset"), Screens.Shows(TEXT("Logo")));
			TestTrue(TEXT("Which names it itself"), Presets.Shows(TEXT("LOGO")));
			Screens.Harden(Look(LogoLayer()));
			TestTrue(TEXT("Once the layers are the use's"), Screens.Shows(TEXT("Logo")));
			TestFalse(TEXT("And no other"), Screens.Shows(TEXT("Other")));
		});
	});

	Describe(TEXT("a mask"), [this]() {
		It(TEXT("has every parameter of a layer that shows a drawing but its colours, and is as the file has it with none"), [this]() {
			Show(Rings(4.0));
			TestTrue(TEXT("A layer has none by itself"), At(0.0)[0].Layers[0].Mask.IsEmpty());

			FPerihelionScreenLayer Layer = Rings(4.0);
			Layer.PositionAcross = FPerihelionNumbers::Hard(1.5);
			Layer.Effects.AddDefaulted_GetRef().Kind = EPerihelionScreenEffectKind::Twirl;
			Layer.Mask.Drawing = TEXT("logo");
			const FScreenLayer Bare = MaskAt(Layer, 0.0);
			TestTrue(TEXT("The one stored"), Bare.Drawing == Drawings.Find(TEXT("Logo")));
			TestTrue(TEXT("As the file has it"), Bare.DrawingLook == FScreenDrawingLook());
			TestTrue(TEXT("In the middle of the frame, wherever the layer is"), Bare.Position.IsZero() && Bare.Scale == 1.0 && Bare.Effects.IsEmpty());
			TestFalse(TEXT("The layer shows where it is"), At(0.0)[0].Layers[0].bIsMaskInverted);

			FPerihelionScreenLayer Drawn = LogoLayer();
			Drawn.PositionAcross = FPerihelionNumbers::Hard(0.1);
			Drawn.PositionUp = FPerihelionNumbers::Hard(0.2);
			Drawn.Scale = FPerihelionNumbers::Hard(3.0);
			Drawn.Stretch = FPerihelionNumbers::Hard(0.4);
			Drawn.Rotation = FPerihelionNumbers::Hard(50.0);
			Drawn.Level = FPerihelionNumbers::Hard(0.6);
			Drawn.Draw = FPerihelionNumbers::Hard(0.7);
			Drawn.DrawOrder = EPerihelionScreenDrawOrder::InTurn;
			Drawn.Trace = FPerihelionNumbers::Hard(0.8);
			Drawn.Outline = FPerihelionNumbers::Hard(9.0);
			Drawn.Fill = FPerihelionNumbers::Hard(0.15);
			Drawn.Reveal = FPerihelionNumbers::Hard(0.25);
			Drawn.RevealKind = EPerihelionScreenReveal::FromCentre;
			Drawn.RevealAngle = FPerihelionNumbers::Hard(35.0);
			Drawn.Effects.AddDefaulted_GetRef().Kind = EPerihelionScreenEffectKind::ZoomPulse;

			Layer.Mask = {.Drawing = Drawn.Drawing,
				.bIsInverted = true,
				.Level = Drawn.Level,
				.PositionAcross = Drawn.PositionAcross,
				.PositionUp = Drawn.PositionUp,
				.Scale = Drawn.Scale,
				.Stretch = Drawn.Stretch,
				.Rotation = Drawn.Rotation,
				.Effects = Drawn.Effects,
				.Draw = Drawn.Draw,
				.DrawOrder = Drawn.DrawOrder,
				.Trace = Drawn.Trace,
				.Outline = Drawn.Outline,
				.Fill = Drawn.Fill,
				.Reveal = Drawn.Reveal,
				.RevealKind = Drawn.RevealKind,
				.RevealAngle = Drawn.RevealAngle};
			const FScreenLayer Mask = MaskAt(Layer, 0.0);
			TestTrue(TEXT("Inverted"), At(0.0)[0].Layers[0].bIsMaskInverted);
			Show(Drawn);
			const FScreenLayer Shown = At(0.0)[0].Layers[0];
			TestTrue(TEXT("Shown as the layer shows it"), Mask.DrawingLook == Shown.DrawingLook);
			TestTrue(TEXT("Where the layer has it"), Mask.Position == Shown.Position && Mask.Scale == Shown.Scale && Mask.Stretch == Shown.Stretch && Mask.Rotation == Shown.Rotation);
			TestTrue(TEXT("Through its effects"), Mask.Effects == Shown.Effects && Mask.Effects.Num() == 1);
			TestEqual(TEXT("As strongly"), Mask.Level, 0.6);
		});

		It(TEXT("has no field that a layer has otherwise, but its inversion"), [this]() {
			for (TFieldIterator<FProperty> Field(FPerihelionScreenMask::StaticStruct()); Field; ++Field)
			{
				const FProperty* const Twin = FPerihelionScreenLayerParameters::StaticStruct()->FindPropertyByName(Field->GetFName());
				const bool bIsInversion = Field->GetFName() == GET_MEMBER_NAME_CHECKED(FPerihelionScreenMask, bIsInverted);
				TestTrue(Field->GetName(), bIsInversion ? Twin == nullptr : Twin && Twin->SameType(*Field));
			}
		});

		It(TEXT("runs in its layer's cycle, whatever the generator, and carries on with it"), [this]() {
			FPerihelionScreenLayer Layer = Rings(8.0);
			Layer.Phase = FPerihelionNumbers::Hard(90.0);
			Layer.Direction = EPerihelionScreenDirection::Backward;
			Layer.Curve = EPerihelionScreenCurve::Snap;
			Show(Layer);
			// The mask comes in while the layer runs on at another pace.
			Layer.Beats = 3.0;
			Layer.Mask.Drawing = TEXT("Logo");
			Screens.Follow(Look(Layer), 5.0);
			const FScreenLayer Shown = At(6.0)[0].Layers[0];

			if (!TestEqual(TEXT("The mask"), Shown.Mask.Num(), 1))
			{
				return;
			}

			TestEqual(TEXT("Its beats"), Shown.Mask[0].Beats, 3.0);
			TestEqual(TEXT("Its place in the cycle"), Shown.Mask[0].Phase, Shown.Phase, 1e-9);
			TestTrue(TEXT("Its way and its curve"), Shown.Mask[0].Direction == EScreenDirection::Backward && Shown.Mask[0].Curve == EScreenCurve::Snap);

			// A layer that gives no beats has its generator's.
			Layer.Beats.Reset();
			Show(Layer);
			TestEqual(TEXT("The generator's"), At(0.0)[0].Layers[0].Mask[0].Beats, At(0.0)[0].Layers[0].Beats);
		});

		It(TEXT("carries on in an effect of its own"), [this]() {
			FPerihelionScreenLayer Layer = Rings(4.0);
			Layer.Mask.Drawing = TEXT("Logo");
			Layer.Mask.Effects.AddDefaulted_GetRef().Kind = EPerihelionScreenEffectKind::Glitch;
			Layer.Mask.Effects[0].Beats = 4.0;
			Show(Layer);
			Layer.Mask.Effects[0].Beats = 2.0;
			Screens.Follow(Look(Layer), 6.0);
			const TArray<FScreenLayer> Mask = At(6.0)[0].Layers[0].Mask;

			if (TestTrue(TEXT("The effect"), Mask.Num() == 1 && Mask[0].Effects.Num() == 1))
			{
				TestEqual(TEXT("Cycles"), 6.0 / Mask[0].Effects[0].Beats + Mask[0].Effects[0].Phase / 360.0, 1.5, 1e-9);
			}
		});

		It(TEXT("tells an echo where it was at each picture before, by its layer's beats"), [this]() {
			FPerihelionScreenLayer Layer = Rings(4.0);
			Layer.Mask.Drawing = TEXT("Logo");
			Layer.Mask.PositionAcross = Between(-0.5, 0.5);
			FPerihelionScreenEffect& Echo = Layer.Mask.Effects.AddDefaulted_GetRef();
			Echo.Kind = EPerihelionScreenEffectKind::Echo;
			Echo.Count = FPerihelionCounts::Hard(2);
			Echo.Size = FPerihelionNumbers::Hard(0.125);
			const TArray<FScreenDrawingMoment> Earlier = MaskAt(Layer, 1.25).DrawingBefore;

			if (TestEqual(TEXT("The picture before"), Earlier.Num(), 1))
			{
				TestEqual(TEXT("Half a beat before"), Earlier[0].Place.Position.X, MaskAt(Layer, 0.75).Position.X, 1e-9);
			}
		});

		It(TEXT("is changed field by field in an override, which gives a layer one and does nothing without a drawing"), [this]() {
			FPerihelionScreenLayer Layer = Rings(4.0);
			Layer.Mask.Drawing = TEXT("Logo");
			Layer.Mask.Scale = FPerihelionNumbers::Hard(2.0);
			Layer.Mask.Level = FPerihelionNumbers::Hard(0.5);
			Presets.Store(Look(Layer));
			FPerihelionScreenUse Use = UseOf(EPerihelionScreenSurfaces::Wall);
			FPerihelionScreenOverride& Override = Use.Overrides.AddDefaulted_GetRef();
			Override.Name = TEXT("rings");
			Override.Mask.Scale = FPerihelionNumbers::Hard(3.0);
			Override.Mask.bIsInverted = true;
			Screens = Perihelion::FHeldScreens();
			Screens.Hold({{Use}}, Presets, 0.0);
			const FScreenLayer Changed = At(0.0)[0].Layers[0];

			if (TestEqual(TEXT("The layer's"), Changed.Mask.Num(), 1))
			{
				TestEqual(TEXT("What the override gives"), Changed.Mask[0].Scale, 3.0);
				TestEqual(TEXT("What it leaves"), Changed.Mask[0].Level, 0.5);
				TestTrue(TEXT("Its inversion"), Changed.bIsMaskInverted);
			}

			Screens.Follow(Look(Rings(4.0)), 0.0);
			TestTrue(TEXT("None without a drawing"), At(0.0)[0].Layers[0].Mask.IsEmpty());

			Use.Overrides[0].Mask.Drawing = TEXT("LOGO");
			Presets.Store(Look(Rings(4.0)));
			Screens.Hold({{Use}}, Presets, 1.0);
			TestEqual(TEXT("One of the override's own"), At(1.0)[0].Layers[0].Mask.Num(), 1);
		});

		It(TEXT("runs with the show's beat only where something of it moves"), [this]() {
			FPerihelionScreenLayer Layer = Rings(0.0);
			Layer.Mask.Drawing = TEXT("Logo");
			Show(Layer);
			TestTrue(TEXT("It stands on a layer that stands"), Screens.PanelsChangingFrom(1.0).IsEmpty());
			Layer.Mask.Rotation = Between(0.0, 90.0);
			Show(Layer);
			TestFalse(TEXT("It turns"), Screens.PanelsChangingFrom(1.0).IsEmpty());
		});

		It(TEXT("names its drawing as a layer names its own"), [this]() {
			FPerihelionScreenLayer Layer = Rings(4.0);
			Layer.Mask.Drawing = TEXT("logo");
			Presets.Store(Look(Layer));
			TestTrue(TEXT("In a preset"), Presets.Shows(TEXT("LOGO")));

			FPerihelionScreenUse Use = UseOf(EPerihelionScreenSurfaces::Wall);
			FPerihelionScreenOverride& Override = Use.Overrides.AddDefaulted_GetRef();
			Override.Name = TEXT("Rings");
			Override.Mask.Drawing = TEXT("Wave");
			Screens.Hold({{Use}}, Presets, 0.0);
			TestTrue(TEXT("In an override"), Screens.Shows(TEXT("wave")));
			TestFalse(TEXT("And no other"), Screens.Shows(TEXT("Logo")));
		});
	});

	Describe(TEXT("a preset"), [this]() {
		It(TEXT("shows its new layers on every use once it is stored again"), [this]() {
			Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall), UseOf(EPerihelionScreenSurfaces::Booth)}}, Presets, 1.0);
			FPerihelionScreenLayer Wide = Rings(4.0);
			Wide.Width = FPerihelionNumbers::Hard(0.9);
			Presets.Store(Look(Wide));
			Screens.Follow(Look(Wide), 2.0);
			const TArray<FScreenUse> Uses = At(2.0);

			TestEqual(TEXT("Uses"), Uses.Num(), 2);
			TestEqual(TEXT("The first"), Uses[0].Layers[0].Width, 0.9);
			TestEqual(TEXT("The second"), Uses[1].Layers[0].Width, 0.9);
			TestEqual(TEXT("Without a crossing"), Uses[1].Crossed, 1.0);
		});

		It(TEXT("leaves its uses the layers it had last, which a later one of its name leaves alone"), [this]() {
			Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall)}}, Presets, 1.0);
			Screens.Harden(Look(Rings(4.0)));
			Screens.Follow(Look(Rings(8.0)), 2.0);

			TestEqual(TEXT("The beats"), At(2.0)[0].Layers[0].Beats, 4.0);
			TestTrue(TEXT("Told as its own"), Screens.StatesAt(2.0)[0].Use.Preset.IsEmpty());
			TestEqual(TEXT("With the layers"), Screens.StatesAt(2.0)[0].Use.Layers.Num(), 1);
		});

		It(TEXT("keeps a use's overrides on it, and one without its layer until the layer is there"), [this]() {
			FPerihelionScreenUse Use = UseOf(EPerihelionScreenSurfaces::Wall);
			FPerihelionScreenOverride Ringed;
			Ringed.Name = TEXT("RINGS");
			Ringed.Glow = FPerihelionNumbers::Hard(0.7);
			FPerihelionScreenOverride Waiting;
			Waiting.Name = TEXT("Beams");
			Waiting.Glow = FPerihelionNumbers::Hard(0.3);
			Use.Overrides = {Ringed, Waiting};
			Screens.Hold({{Use}}, Presets, 1.0);
			TestEqual(TEXT("On its layer"), At(1.0)[0].Layers[0].Glow, 0.7);
			TestEqual(TEXT("Both kept"), Screens.StatesAt(1.0)[0].Use.Overrides.Num(), 2);

			FPerihelionScreenPreset Both = Look(Rings(4.0));
			FPerihelionScreenLayer Beams = Rings(2.0);
			Beams.Name = TEXT("Beams");
			Both.Layers.Add(Beams);
			Screens.Follow(Both, 2.0);
			TestEqual(TEXT("On the one that came"), At(2.0)[0].Layers[1].Glow, 0.3);
		});

		It(TEXT("takes the screens' colours without a palette, and a removed colour preset's colour as its own"), [this]() {
			Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall)}}, Presets, 1.0);
			TestTrue(TEXT("The screens'"), At(1.0)[0].Layers[0].Palette == TArray<FLinearColor>{FLinearColor::Blue, FLinearColor::Red});

			FPerihelionColorPreset Green;
			Green.Name = TEXT("Green");
			Green.Color.Take(FLinearColor::Green);
			Colors.Store(Green);
			FPerihelionScreenLayer Layer = Rings(4.0);
			Layer.Palette = {FPerihelionColor::Following(TEXT("Green"))};
			Screens.Follow(Look(Layer), 2.0);
			Screens.Harden(Green);
			Colors.Remove(TEXT("Green"));
			TestTrue(TEXT("Its own"), At(2.0)[0].Layers[0].Palette[0].Equals(FLinearColor::Green));
		});
	});

	Describe(TEXT("the cycles"), [this]() {
		It(TEXT("carry on from where they are when their beats change, and run at the new pace from there"), [this]() {
			Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall)}}, Presets, 0.0);
			const double Before = CyclesAt(37.3);
			Screens.Follow(Look(Rings(3.0)), 37.3);

			TestEqual(TEXT("At the change"), CyclesAt(37.3), Before, 1e-9);
			TestEqual(TEXT("Three beats on"), CyclesAt(40.3), Before + 1.0, 1e-9);
		});

		It(TEXT("carry on through a stop and out of it"), [this]() {
			Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall)}}, Presets, 0.0);
			const double Before = CyclesAt(10.0);
			Screens.Follow(Look(Rings(0.0)), 10.0);
			TestEqual(TEXT("Stood"), CyclesAt(20.0), Before, 1e-9);
			Screens.Follow(Look(Rings(8.0)), 20.0);
			TestEqual(TEXT("On again"), CyclesAt(28.0), Before + 1.0, 1e-9);
		});

		It(TEXT("carry on in a use sent again, and run on the show's clock in one that is resynced"), [this]() {
			Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall)}}, Presets, 0.0);
			Presets.Store(Look(Rings(3.0)));
			Screens.Follow(Look(Rings(3.0)), 10.0);
			const double Before = CyclesAt(11.0);
			Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall)}}, Presets, 11.0);
			TestEqual(TEXT("Sent again"), CyclesAt(11.0), Before, 1e-9);

			FPerihelionScreenUse Resynced = UseOf(EPerihelionScreenSurfaces::Wall);
			Resynced.bIsResynced = true;
			Screens.Hold({{Resynced}}, Presets, 12.0);
			TestEqual(TEXT("Resynced"), CyclesAt(12.0), 4.0, 1e-9);
		});

		It(TEXT("carry on in an effect of the same kind and place"), [this]() {
			FPerihelionScreenLayer Layer = Rings(4.0);
			Layer.Effects.AddDefaulted_GetRef().Kind = EPerihelionScreenEffectKind::Glitch;
			Layer.Effects[0].Beats = 4.0;
			Presets.Store(Look(Layer));
			Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall)}}, Presets, 0.0);
			Layer.Effects[0].Beats = 2.0;
			Screens.Follow(Look(Layer), 6.0);
			const FScreenEffect Effect = At(6.0)[0].Layers[0].Effects[0];

			TestEqual(TEXT("Cycles"), 6.0 / Effect.Beats + Effect.Phase / 360.0, 1.5, 1e-9);
		});
	});

	Describe(TEXT("a phaser"), [this]() {
		It(TEXT("moves a number and a whole number of a layer and one of its effect with the show's beat"), [this]() {
			FPerihelionScreenLayer Layer = Rings(4.0);
			FPerihelionNumberStep Low;
			Low.Value = 0.2;
			FPerihelionNumberStep High;
			High.Value = 0.8;
			FPerihelionNumbers Moving;
			Moving.Phaser.Steps = {Low, High};
			Layer.Width = Moving;
			Layer.Effects.AddDefaulted_GetRef().Kind = EPerihelionScreenEffectKind::Glitch;
			Layer.Effects[0].Angle = Moving;
			Layer.Effects[0].Wet = MoveTemp(Moving);
			FPerihelionCountStep Few;
			Few.Value = 2;
			FPerihelionCountStep Many;
			Many.Value = 9;
			Layer.Count.Phaser.Steps = {Few, Many};
			Presets.Store(Look(Layer));
			Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall)}}, Presets, 0.0);
			const FScreenLayer First = At(0.0)[0].Layers[0];
			const FScreenLayer Second = At(2.0)[0].Layers[0];

			TestNotEqual(TEXT("The width"), First.Width, Second.Width);
			TestNotEqual(TEXT("The count"), First.Count, Second.Count);
			TestNotEqual(TEXT("The effect"), First.Effects[0].Wet, Second.Effects[0].Wet);
			TestNotEqual(TEXT("The effect's direction"), First.Effects[0].Angle, Second.Effects[0].Angle);
			TestEqual(TEXT("A pass later as before"), At(4.0)[0].Layers[0].Width, First.Width, 1e-9);
		});
	});

	Describe(TEXT("a crossing"), [this]() {
		It(TEXT("comes in over its beats, and shows alike after a run and a jump"), [this]() {
			Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall)}}, Presets, 0.0);
			Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall, 4.0)}}, Presets, 10.0);
			const FHeldScreens Jumping = Screens;
			TestEqual(TEXT("Begins at nothing"), Screens.StatesAt(10.0).Last().Crossed, 0.0);
			TestEqual(TEXT("Half way"), Screens.StatesAt(12.0).Last().Crossed, 0.5, 1e-9);
			TestEqual(TEXT("Both show"), At(12.0).Num(), 2);

			for (int32 Step = 0; Step < 30; ++Step)
			{
				Screens.Settle(10.0 + 0.1 * Step);
			}

			TestTrue(TEXT("As a jump has it"), Screens.StatesAt(13.0) == Jumping.StatesAt(13.0));
			Screens.Settle(14.0);
			TestEqual(TEXT("Alone once it is in"), At(14.0).Num(), 1);
		});

		It(TEXT("waits for the next beat, bar or phrase, and for none where it is on one"), [this]() {
			/**
			 * How far a cut asked for at a beat with a start has come at another beat.
			 */
			const auto CutAt = [this](const EPerihelionScreenCrossingStart Start, const double Asked, const double Beat) {
				Screens = Perihelion::FHeldScreens();
				FPerihelionScreenUse Use = UseOf(EPerihelionScreenSurfaces::Wall);
				Use.Crossing.Start = Start;
				Screens.Hold({{Use}}, Presets, Asked);

				return Screens.StatesAt(Beat)[0].Crossed;
			};

			TestEqual(TEXT("Now"), CutAt(EPerihelionScreenCrossingStart::Now, 5.3, 5.3), 1.0);
			TestEqual(TEXT("Before the beat"), CutAt(EPerihelionScreenCrossingStart::Beat, 5.3, 5.9), 0.0);
			TestEqual(TEXT("On the beat"), CutAt(EPerihelionScreenCrossingStart::Beat, 5.3, 6.0), 1.0);
			TestEqual(TEXT("Before the bar"), CutAt(EPerihelionScreenCrossingStart::Bar, 5.3, 7.9), 0.0);
			TestEqual(TEXT("On the bar"), CutAt(EPerihelionScreenCrossingStart::Bar, 5.3, 8.0), 1.0);
			TestEqual(TEXT("Before the phrase"), CutAt(EPerihelionScreenCrossingStart::Phrase, 5.3, 15.9), 0.0);
			TestEqual(TEXT("On the phrase"), CutAt(EPerihelionScreenCrossingStart::Phrase, 5.3, 16.0), 1.0);
			TestEqual(TEXT("Asked on a bar"), CutAt(EPerihelionScreenCrossingStart::Bar, 8.0, 8.0), 1.0);
		});

		It(TEXT("runs on over the end of the show"), [this]() {
			const double Loop = Score::ActCount * Score::BeatsPerAct;
			Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall, 4.0)}}, Presets, Loop - 1.0);

			TestEqual(TEXT("A beat into the show's next run"), Screens.StatesAt(1.0)[0].Crossed, 0.5, 1e-9);
		});

		It(TEXT("does not play again once it has come in"), [this]() {
			Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall, 4.0)}}, Presets, 10.0);
			Screens.Settle(14.0);

			TestEqual(TEXT("At its beats of the show's next run"), Screens.StatesAt(11.0)[0].Crossed, 1.0);
		});

		It(TEXT("gives way to a later use where it has not begun, and keeps at most four on their way"), [this]() {
			FPerihelionScreenUse Waiting = UseOf(EPerihelionScreenSurfaces::Wall);
			Waiting.Crossing.Start = EPerihelionScreenCrossingStart::Phrase;
			Screens.Hold({{Waiting}}, Presets, 1.0);
			Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall)}}, Presets, 2.0);
			TestEqual(TEXT("The later one alone"), Screens.StatesAt(17.0).Num(), 1);

			for (int32 Use = 0; Use < 8; ++Use)
			{
				Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall, 32.0)}}, Presets, 20.0 + Use);
			}

			TestEqual(TEXT("Four"), Screens.StatesAt(28.0).Num(), 4);
		});
	});

	It(TEXT("names the panels that change: under a use that runs, crosses or waits, and under none that stands"), [this]() {
		Presets.Store(Look(Rings(0.0)));
		Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall)}}, Presets, 1.0);
		TestEqual(TEXT("Standing"), Screens.PanelsChangingFrom(1.0).Num(), 0);
		Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Booth, 4.0)}}, Presets, 2.0);
		TestEqual(TEXT("Crossing"), Screens.PanelsChangingFrom(3.0).Num(), 1);
		TestEqual(TEXT("Once it is in"), Screens.PanelsChangingFrom(6.0).Num(), 0);
		Screens.Follow(Look(Rings(4.0)), 7.0);
		TestEqual(TEXT("Running"), Screens.PanelsChangingFrom(7.0).Num(), 2);
		FPerihelionScreenLayer Phased = Rings(0.0);
		Phased.Count.Phaser.Steps.SetNum(2);
		Screens.Follow(Look(Phased), 8.0);
		TestEqual(TEXT("Through a phaser"), Screens.PanelsChangingFrom(8.0).Num(), 2);
	});

	It(TEXT("takes only the panels a later use covers from an earlier one"), [this]() {
		Screens.Hold({{UseOf(EPerihelionScreenSurfaces::All)}}, Presets, 1.0);
		Screens.Hold({{UseOf(EPerihelionScreenSurfaces::Wall)}}, Presets, 2.0);
		const TArray<FScreenUse> Uses = At(2.0);

		TestEqual(TEXT("Both"), Uses.Num(), 2);
		TestEqual(TEXT("One panel less"), Uses[0].Panels.Num(), Uses[0].LaidOn.Num() - 1);
		TestEqual(TEXT("The one"), Uses[1].Panels.Num(), 1);
	});

	It(TEXT("spreads a phase over its panels, from none on the first to all of it on the last"), [this]() {
		FPerihelionScreenUse Use = UseOf(EPerihelionScreenSurfaces::Rails);
		Use.PhaseAcross = 90.0;
		Screens.Hold({{Use}}, Presets, 1.0);
		const TArray<FScreenUsePanel> Panels = At(1.0)[0].Panels;

		TestEqual(TEXT("The first"), Panels[0].Behind, 0.0, 1e-9);
		TestEqual(TEXT("The last"), Panels.Last().Behind, 0.25, 1e-9);
	});
}

#endif
