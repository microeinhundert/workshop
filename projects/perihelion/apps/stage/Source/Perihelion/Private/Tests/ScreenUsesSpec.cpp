#include "Misc/AutomationTest.h"

#include "Score.h"
#include "ScreenAtlas.h"
#include "Screens/ScreenLight.h"
#include "Screens/ScreenPanels.h"
#include "Screens/ScreenPictures.h"
#include "Screens/ScreenUses.h"
#include "Svg/SvgBuild.h"
#include "Svg/SvgReader.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The programmer's pictures on the LED panels: how each fit lays one
 * on a panel, which faces they cover and how much light they give.
 */
BEGIN_DEFINE_SPEC(FScreenUsesSpec, "Perihelion.ScreenUses", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A use of one plain colour on some panels, by their places in `ScreenPanels::All()`.
 */
static Perihelion::FScreenUse Plain(const FLinearColor& Color, const TConstArrayView<int32> Panels)
{
	Perihelion::FScreenUse Use;
	Use.Layers = {{.Generator = Perihelion::EScreenGenerator::Gradient, .Palette = {Color}, .Contrast = 0.0}};

	for (const int32 Panel : Panels)
	{
		Use.Panels.Add({.Panel = Panel, .Place = Use.LaidOn.Num()});
		Use.LaidOn.Add(Panel);
	}

	return Use;
}

/**
 * A use of a drawing of four plain quarters over the whole of a square
 * picture on some panels: red and green above, blue and white below.
 */
static Perihelion::FScreenUse Quarters(const TConstArrayView<int32> Panels)
{
	const auto Picture = Perihelion::SvgReader::PictureOf(TEXT("<svg viewBox=\"0 0 2 2\"><path fill=\"red\" d=\"M0 0h1v1h-1z\"/><path fill=\"#0f0\" d=\"M1 0h1v1h-1z\"/><path fill=\"#00f\" d=\"M0 1h1v1h-1z\"/><path fill=\"#fff\" d=\"M1 1h1v1h-1z\"/></svg>"));
	Perihelion::FScreenUse Use = Plain(FLinearColor::White, Panels);
	Use.Layers = {{.Generator = Perihelion::EScreenGenerator::Drawing, .Palette = {FLinearColor::White}, .Softness = 0.0, .Glow = 0.0}};
	Use.Layers[0].Drawing = MakeShared<const Perihelion::FSvgDrawing>(Perihelion::SvgBuild::DrawingOf(Picture.GetValue()).StealValue());
	Use.Layers[0].DrawingLook.Paint = Perihelion::EScreenDrawingPaint::Own;

	return Use;
}

/**
 * Where along one way of a picture a place past its frame lies again, the frame's
 * edges so far from its middle, once the picture is repeated or mirrored there.
 */
static double FoldedAlong(const double Along, const double Half, const Perihelion::EScreenFit Fit)
{
	const double Frames = FMath::FloorToDouble((Along + Half) / (2.0 * Half));
	const double Repeated = Along - 2.0 * Half * Frames;

	switch (Fit)
	{
		case Perihelion::EScreenFit::Repeat:
			return Repeated;
		case Perihelion::EScreenFit::Mirror:
			return FMath::Fmod(FMath::Abs(Frames), 2.0) == 1.0 ? -Repeated : Repeated;
		default:
			return Along;
	}
}

/**
 * The point of a picture at a place of a face that shows it so.
 */
static FVector2D PictureAt(const Perihelion::ScreenText::FStageFaceMap& Map, const FVector2D& Within, const Perihelion::EScreenFit Fit)
{
	const FVector2D Place(Map.Centre.x + Within.X * Map.Right.x + Within.Y * Map.Up.x, Map.Centre.y + Within.X * Map.Right.y + Within.Y * Map.Up.y);

	return FVector2D(FoldedAlong(Place.X, Map.Aspect, Fit), FoldedAlong(Place.Y, 1.0, Fit));
}

/**
 * The colour that drawing has at a place of its picture: black round it.
 */
static FLinearColor QuarterAt(const FVector2D& Place)
{
	if (FMath::Abs(Place.X) > 1.0 || FMath::Abs(Place.Y) > 1.0)
	{
		return FLinearColor::Black;
	}

	const FLinearColor Above = Place.X < 0.0 ? FLinearColor::Red : FLinearColor::Green;
	const FLinearColor Below = Place.X < 0.0 ? FLinearColor::Blue : FLinearColor::White;

	return Place.Y > 0.0 ? Above : Below;
}

/**
 * Every panel there is.
 */
static TArray<int32> Everywhere()
{
	TArray<int32> Panels;

	for (int32 Panel = 0; Panel < Perihelion::ScreenPanels::Count; ++Panel)
	{
		Panels.Add(Panel);
	}

	return Panels;
}

/**
 * The first panel of a group.
 */
static int32 FirstOf(const EPerihelionScreenSurfaces Group)
{
	return Perihelion::ScreenPanels::All().IndexOfByPredicate([Group](const Perihelion::FScreenPanel& Panel) {
		return Panel.Group == Group;
	});
}

/**
 * How the front of a panel shows a use, once the use is laid so.
 */
static Perihelion::ScreenText::FStageFaceMap FrontOf(const int32 Panel, const Perihelion::EScreenFrame Frame, const Perihelion::EScreenFit Fit)
{
	Perihelion::FShowFrame Show = Perihelion::Score::FrameAt(20.0);
	Perihelion::FScreenUse Use = Plain(FLinearColor::White, {Panel});
	Use.Frame = Frame;
	Use.Fit = Fit;
	Show.ScreenUses = {Use};

	return Perihelion::ScreenUses::DrawingsOf(Show)[0].Faces[0];
}

/**
 * A quiet moment of the first act, seconds, with no cue's graphic and no crossing.
 */
static constexpr double Quiet = 2.0;

/**
 * The mean colour of the LED faces at that moment with some uses on them.
 */
static FLinearColor MeanWith(const TArray<Perihelion::FScreenUse>& Uses)
{
	const Perihelion::FShowState State = Perihelion::Score::FrameAt(Quiet).Show;

	return Perihelion::ScreenUses::LightOver(State, Uses, State.Clock.Beat).Mean();
}

/**
 * The same as the drawing has it, from its own maps on a fine grid of every face.
 */
static FLinearColor DrawnMean(const TArray<Perihelion::FScreenUse>& Uses)
{
	using namespace Perihelion;

	constexpr int32 Grid = 24;
	FShowFrame Show = Score::FrameAt(Quiet);
	Show.ScreenUses = Uses;
	const FScreenDrawing Drawing = ScreenPictures::DrawingOf(Show);
	FLinearColor Sum = FLinearColor::Black;
	double All = 0.0;

	for (const ScreenAtlas::FFace& Face : ScreenAtlas::Faces())
	{
		const double Area = Face.Panel.Width * Face.Panel.Height;
		All += Area;

		for (int32 Place = 0; Place < Grid * Grid; ++Place)
		{
			const FIntPoint Cell(Place % Grid, Place / Grid);
			FLinearColor Color = FLinearColor::Black;

			for (const FScreenUseDrawing& Use : Drawing.Uses)
			{
				const ScreenText::FStageFaceMap* const Map = Use.Faces.FindByPredicate([&Face](const ScreenText::FStageFaceMap& Own) {
					return Face.Corner == FIntPoint(Own.CornerAcross, Own.CornerDown);
				});
				Color = Map ? ScreenLight::ComposedOver(Color, Use, *Map, 2.0 * (FVector2D(Cell) + 0.5) / Grid - FVector2D::UnitVector) : Color;
			}

			Sum += ScreenLight::HeldToWhite(Color) * static_cast<float>(Area / (Grid * Grid));
		}
	}

	return Sum * static_cast<float>(1.0 / All);
}

END_DEFINE_SPEC(FScreenUsesSpec)

void FScreenUsesSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("A use on the canvas"), [this]() {
		It(TEXT("shows each panel the window the show's own picture has there"), [this]() {
			const FShowFrame Show = Score::FrameAt(20.0);
			const int32 Rail = FirstOf(EPerihelionScreenSurfaces::Rails);
			const ScreenText::FStageFaceMap Window = ScreenPictures::WindowIn(Show, ScreenPanels::All()[Rail].Front);
			const ScreenText::FStageFaceMap Front = FrontOf(Rail, EScreenFrame::Canvas, EScreenFit::Fill);

			TestEqual(TEXT("Across"), Front.Centre.x, Window.Centre.x);
			TestEqual(TEXT("Up"), Front.Centre.y, Window.Centre.y);
			TestEqual(TEXT("Wide"), Front.Right.x, Window.Right.x);
		});

		It(TEXT("stretches the whole picture over the panels it was laid on"), [this]() {
			const ScreenText::FStageFaceMap Wall = FrontOf(FirstOf(EPerihelionScreenSurfaces::Wall), EScreenFrame::Canvas, EScreenFit::Stretch);

			TestEqual(TEXT("The middle"), Wall.Centre.x, 0.0f, 1e-4f);
			TestEqual(TEXT("From side to side"), Wall.Right.x, Wall.Aspect, 1e-4f);
			TestEqual(TEXT("From bottom to top"), Wall.Up.y, 1.0f, 1e-4f);
		});
	});

	Describe(TEXT("A use on each panel"), [this]() {
		It(TEXT("fills the panel without a border, fits the picture whole, or stretches it"), [this]() {
			const int32 Wing = FirstOf(EPerihelionScreenSurfaces::Wings);
			const ScreenAtlas::FFace& Face = ScreenAtlas::Faces()[ScreenPanels::All()[Wing].Front];
			const float Shape = static_cast<float>(Face.Texels.X) / static_cast<float>(Face.Texels.Y);
			const ScreenText::FStageFaceMap Fill = FrontOf(Wing, EScreenFrame::Panel, EScreenFit::Fill);
			const ScreenText::FStageFaceMap Fit = FrontOf(Wing, EScreenFrame::Panel, EScreenFit::Fit);
			const ScreenText::FStageFaceMap Stretch = FrontOf(Wing, EScreenFrame::Panel, EScreenFit::Stretch);

			TestEqual(TEXT("Filled, the frame is the panel's"), Fill.Aspect, Shape, 1e-4f);
			TestEqual(TEXT("and undistorted"), Fill.Right.x / Fill.Up.y, Shape, 1e-4f);
			TestEqual(TEXT("Fitted, undistorted"), Fit.Right.x / Fit.Up.y, Shape, 1e-4f);
			TestTrue(TEXT("and whole"), Fit.Right.x >= Fit.Aspect - 1e-4f && Fit.Up.y >= 1.0f - 1e-4f);
			TestEqual(TEXT("with black round it"), Fit.Outside, ScreenText::StageOutsideIsBlack);
			TestEqual(TEXT("Stretched, from side to side"), Stretch.Right.x, Stretch.Aspect, 1e-4f);
			TestEqual(TEXT("and from bottom to top"), Stretch.Up.y, 1.0f, 1e-4f);
		});

		It(TEXT("repeats or mirrors the picture past its frame"), [this]() {
			const int32 Wing = FirstOf(EPerihelionScreenSurfaces::Wings);

			TestEqual(TEXT("Repeated"), FrontOf(Wing, EScreenFrame::Panel, EScreenFit::Repeat).Outside, ScreenText::StageOutsideRepeats);
			TestEqual(TEXT("Mirrored"), FrontOf(Wing, EScreenFrame::Panel, EScreenFit::Mirror).Outside, ScreenText::StageOutsideMirrors);
		});

		It(TEXT("runs each panel behind the clock by its own delay, and numbers it in the use's order"), [this]() {
			FShowFrame Show = Score::FrameAt(20.0);
			FScreenUse Use = Plain(FLinearColor::White, {3, 1});
			Use.Panels[1].Behind = 0.25;
			Show.ScreenUses = {Use};
			const TArray<FScreenUseDrawing> Drawings = ScreenUses::DrawingsOf(Show);

			TestEqual(TEXT("The first"), Drawings[0].Faces[0].Phase, 0.0f);
			TestEqual(TEXT("The second"), Drawings[0].Faces[1].Phase, -0.25f);
			TestEqual(TEXT("Its number"), Drawings[0].Faces[1].Panel, 1);
			TestEqual(TEXT("Of"), Drawings[0].Faces[1].PanelCount, 2);
		});
	});

	It(TEXT("shows a drawing through each frame and fit, sharp at the panel's own texels"), [this]() {
		const int32 Wing = FirstOf(EPerihelionScreenSurfaces::Wings);
		const FIntPoint Texels = ScreenAtlas::Faces()[ScreenPanels::All()[Wing].Front].Texels;
		const double Shape = static_cast<double>(Texels.X) / Texels.Y;

		for (const EScreenFit Fit : {EScreenFit::Fill, EScreenFit::Fit, EScreenFit::Stretch, EScreenFit::Repeat, EScreenFit::Mirror})
		{
			FShowFrame Show = Score::FrameAt(20.0);
			FScreenUse Use = Quarters({Wing});
			Use.Frame = EScreenFrame::Panel;
			Use.Fit = Fit;
			Use.Layers[0].Place.Scale = 0.5;
			Show.ScreenUses = {Use};
			const FScreenUseDrawing Drawn = ScreenUses::DrawingsOf(Show)[0];
			const ScreenText::FStageFaceMap& Map = Drawn.Faces[0];
			int32 Held = 0;
			int32 Wrong = 0;
			int32 Mixed = 0;

			for (int32 Place = 0; Place < Texels.X * Texels.Y; ++Place)
			{
				const FIntPoint Texel(Place % Texels.X, Place / Texels.X);
				const FVector2D Within = 2.0 * (FVector2D(Texel) + 0.5) / FVector2D(Texels) - FVector2D::UnitVector;
				// The layer shows the drawing at half its size.
				const FVector2D Shown = 2.0 * PictureAt(Map, Within, Fit);
				const double Edge = FMath::Min3(FMath::Abs(Shown.X), FMath::Abs(Shown.Y), FMath::Min(FMath::Abs(FMath::Abs(Shown.X) - 1.0), FMath::Abs(FMath::Abs(Shown.Y) - 1.0)));
				const FLinearColor Color = ScreenLight::ColorAt(Drawn.Layers, Map, Within);

				if (Edge < 2.0 * Map.Footprint)
				{
					++Mixed;
					continue;
				}

				++Held;
				Wrong += Color.Equals(QuarterAt(Shown), 0.001f) ? 0 : 1;
			}

			const FString Which = FString::Printf(TEXT("of the fit %d on a panel %.2f wide by its height"), static_cast<int32>(Fit), Shape);
			TestEqual(TEXT("places in another colour ") + Which, Wrong, 0);
			TestTrue(FString::Printf(TEXT("%d places held against it and %d at an edge %s"), Held, Mixed, *Which), Held > Mixed && Mixed > 0);
		}

		TestTrue(TEXT("each panel its window of one canvas"), DrawnMean({Quarters(Everywhere())}).Equals(MeanWith({Quarters(Everywhere())}), 0.03f));
	});

	It(TEXT("crosses a drawing in as any other picture"), [this]() {
		const int32 Wall = FirstOf(EPerihelionScreenSurfaces::Wall);
		FShowFrame Show = Score::FrameAt(20.0);
		FScreenUse Coming = Quarters({Wall});
		Coming.Fit = EScreenFit::Stretch;
		Coming.Crossing = EScreenCrossing::Cross;
		Coming.Crossed = 0.5;
		Show.ScreenUses = {Plain(FLinearColor::Red, {Wall}), Coming};
		TArray<FScreenUseDrawing> Drawn = ScreenUses::DrawingsOf(Show);
		/**
		 * The colour of the wall in the middle of its upper right quarter, the green one of the drawing.
		 */
		const auto Shown = [&Drawn]() {
			return ScreenLight::ColorAt(Drawn, Drawn[1].Faces[0], FVector2D(0.1, 0.5));
		};
		Drawn[1].Crossed = 0.0f;
		TestTrue(TEXT("before it comes"), Shown().Equals(FLinearColor::Red, 0.001f));
		Drawn[1].Crossed = 0.5f;
		TestTrue(FString::Printf(TEXT("half of each is %s"), *Shown().ToString()), Shown().Equals(FLinearColor(0.5f, 0.5f, 0.0f), 0.001f));
		Drawn[1].Crossed = 1.0f;
		TestTrue(TEXT("once it is there"), Shown().Equals(FLinearColor::Green, 0.001f));
		const FScreenUse Red = Plain(FLinearColor::Red, Everywhere());
		FScreenUse Over = Quarters(Everywhere());

		for (const EScreenCrossing Crossing : {EScreenCrossing::Cross, EScreenCrossing::Dip, EScreenCrossing::Wipe, EScreenCrossing::Iris})
		{
			Over.Crossing = Crossing;
			Over.Crossed = 0.7;
			const FLinearColor Known = MeanWith({Red, Over});
			const FLinearColor Drawing = DrawnMean({Red, Over});
			TestTrue(FString::Printf(TEXT("Crossing %d: %s known, %s shown"), static_cast<int32>(Crossing), *Known.ToString(), *Drawing.ToString()), Known.Equals(Drawing, 0.05f));
		}
	});

	It(TEXT("turns a batten's back round for whoever stands behind it, and leaves it mirrored where it should not"), [this]() {
		FShowFrame Show = Score::FrameAt(20.0);
		Show.ScreenUses = {Plain(FLinearColor::White, {FirstOf(EPerihelionScreenSurfaces::Battens)})};
		const float Flipped = ScreenUses::DrawingsOf(Show)[0].Faces[1].Right.x;
		Show.ScreenUses[0].bIsBackFlipped = false;

		TestEqual(TEXT("The other way across"), ScreenUses::DrawingsOf(Show)[0].Faces[1].Right.x, -Flipped);
	});

	Describe(TEXT("The drawing"), [this]() {
		It(TEXT("leaves the show's picture out only where a use has come in whole"), [this]() {
			FShowFrame Show = Score::FrameAt(20.0);
			Show.ScreenUses = {Plain(FLinearColor::White, {0})};
			TestEqual(TEXT("Covered"), ScreenPictures::DrawingOf(Show).Uses[0].Faces.Num(), ScreenAtlas::Faces().Num() - 1);

			Show.ScreenUses[0].Crossing = EScreenCrossing::Cross;
			Show.ScreenUses[0].Crossed = 0.5;
			TestEqual(TEXT("On its way"), ScreenPictures::DrawingOf(Show).Uses[0].Faces.Num(), ScreenAtlas::Faces().Num());
			TestEqual(TEXT("Over the show's"), ScreenPictures::DrawingOf(Show).Uses.Num(), 2);
		});
	});

	Describe(TEXT("The light"), [this]() {
		It(TEXT("is the picture's own where one is on every panel, whatever the show plays"), [this]() {
			const FLinearColor Color(0.5f, 0.25f, 0.0f);
			TestTrue(TEXT("The colour"), MeanWith({Plain(Color, Everywhere())}).Equals(Color, 1e-3f));
		});

		It(TEXT("stays as it is where a use shows what the show does there"), [this]() {
			const FShowState State = Score::FrameAt(Quiet).Show;
			FScreenUse Same = Plain(FLinearColor::Black, Everywhere());
			Same.Layers = ScreenPictures::LookOf(State.Screens.Look, State.Screens, 1.0);
			const FLinearColor Playback = MeanWith({});

			TestTrue(TEXT("The show gives light"), Playback.GetLuminance() > 0.0f);
			TestTrue(FString::Printf(TEXT("On every panel: %s, by the show %s"), *MeanWith({Same}).ToString(), *Playback.ToString()), MeanWith({Same}).Equals(Playback, 1e-6f));
			Same.Crossing = EScreenCrossing::Cross;
			Same.Crossed = 0.5;
			TestTrue(TEXT("On its way"), MeanWith({Same}).Equals(Playback, 1e-6f));
			Same.Crossed = 1.0;
			Same.Panels.SetNum(Same.Panels.Num() / 2);
			TestTrue(TEXT("On half of them"), MeanWith({Same}).Equals(Playback, 1e-6f));
		});

		It(TEXT("counts each face by its area"), [this]() {
			double Wall = 0.0;
			double All = 0.0;

			for (const ScreenAtlas::FFace& Face : ScreenAtlas::Faces())
			{
				const double Area = Face.Panel.Width * Face.Panel.Height;
				Wall = All > 0.0 ? Wall : Area;
				All += Area;
			}

			const FScreenUse Black = Plain(FLinearColor::Black, Everywhere());
			const FScreenUse White = Plain(FLinearColor::White, {FirstOf(EPerihelionScreenSurfaces::Wall)});
			TestEqual(TEXT("The wall's share"), MeanWith({Black, White}).R, static_cast<float>(Wall / All), 1e-3f);
		});

		It(TEXT("is the same looked ahead from one beat as taken at each, where only some panels change"), [this]() {
			const FShowState State = Score::FrameAt(Quiet).Show;
			const int32 Rail = FirstOf(EPerihelionScreenSurfaces::Rails);
			const FScreenUse Still = Plain(FLinearColor::Green, {FirstOf(EPerihelionScreenSurfaces::Booth)});
			FScreenUse Moving = Plain(FLinearColor::White, {FirstOf(EPerihelionScreenSurfaces::Wall), Rail});
			Moving.Layers = {{.Generator = EScreenGenerator::Rings, .Palette = {FLinearColor::White}, .Cycle = {.Beats = 2.0}}};
			Moving.Crossing = EScreenCrossing::Dip;
			Moving.Crossed = 0.2;
			const ScreenUses::FLight Light = ScreenUses::LightFrom(State, {Still, Moving}, 8.0, {FirstOf(EPerihelionScreenSurfaces::Wall), Rail});

			for (int32 Step = 0; Step < 14; ++Step)
			{
				const double Beat = 8.0 + 0.3 * Step;
				Moving.Crossed = FMath::Min(0.2 + (Beat - 8.0) / 2.0, 1.0);
				const FPanelsLight Ahead = Light({Still, Moving}, Beat);
				const FPanelsLight Taken = ScreenUses::LightOver(State, {Still, Moving}, Beat);

				for (int32 Group = 0; Group < PanelGroupCount; ++Group)
				{
					TestTrue(FString::Printf(TEXT("Group %d at beat %.1f"), Group, Beat), Ahead.Groups[Group].Equals(Taken.Groups[Group], 1e-5f));
				}
			}
		});

		It(TEXT("is each group's own light by its share of the area, which together are the mean of all"), [this]() {
			const FShowState State = Score::FrameAt(Quiet).Show;
			const FScreenUse Black = Plain(FLinearColor::Black, Everywhere());

			for (const EPerihelionScreenSurfaces Group : {EPerihelionScreenSurfaces::Wall, EPerihelionScreenSurfaces::Wings, EPerihelionScreenSurfaces::Booth, EPerihelionScreenSurfaces::Rails, EPerihelionScreenSurfaces::Battens})
			{
				TArray<int32> Panels;

				for (int32 Panel = 0; Panel < ScreenPanels::Count; ++Panel)
				{
					if (ScreenPanels::All()[Panel].Group == Group)
					{
						Panels.Add(Panel);
					}
				}

				const FPanelsLight Light = ScreenUses::LightOver(State, {Black, Plain(FLinearColor::White, Panels)}, State.Clock.Beat);
				const FString Name = FString::Printf(TEXT("Group %d: "), static_cast<int32>(Group));
				TestEqual(Name + TEXT("its own colour"), Light.MeanOf(Group).R, 1.0f, 1e-4f);
				TestEqual(Name + TEXT("its share is all there is"), Light.Mean().R, Light.Groups[FPanelsLight::PlaceOf(Group)].A, 1e-4f);
			}
		});

		It(TEXT("lays the pictures over one another in the order the drawing does"), [this]() {
			const FScreenUse Red = Plain(FLinearColor::Red, Everywhere());
			FScreenUse Blue = Plain(FLinearColor::Blue, Everywhere());

			for (const EScreenCrossing Crossing : {EScreenCrossing::Cross, EScreenCrossing::Dip, EScreenCrossing::Wipe, EScreenCrossing::Iris})
			{
				Blue.Crossing = Crossing;
				Blue.Crossed = 0.7;
				const FLinearColor Known = MeanWith({Red, Blue});
				const FLinearColor Shown = DrawnMean({Red, Blue});
				TestTrue(FString::Printf(TEXT("Crossing %d: %s known, %s shown"), static_cast<int32>(Crossing), *Known.ToString(), *Shown.ToString()), Known.Equals(Shown, 0.05f));
			}
		});
	});
}

#endif
