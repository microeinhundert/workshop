#include "Misc/AutomationTest.h"

#include "FixtureAim.h"
#include "FixtureColor.h"
#include "PixelLines.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "Score.h"
#include "Score/ScoreSteps.h"
#include "Screens/ScreenPictures.h"
#include "Stage/Desk.h"
#include "Stage/ScreenLimits.h"
#include "Stage/ScreenStackCost.h"
#include "StrobeField.h"
#include "Svg/SvgBuild.h"
#include "Svg/SvgCost.h"
#include "Svg/SvgLimits.h"
#include "Svg/SvgReader.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * A millisecond: how close a moment must be.
	 */
	constexpr double Millisecond = 0.001;

	/**
	 * The moment most cases hold the transport at: 1.25 s into the second act, beat 34.67.
	 */
	constexpr double Moment = 16.25;

	/**
	 * A transport held at a moment.
	 */
	FPerihelionTransport HeldAt(const double Seconds)
	{
		FPerihelionTransport Transport;
		Transport.Seconds = Seconds;
		Transport.bIsPlaying = false;

		return Transport;
	}

	/**
	 * A transport that plays from a moment at a rate.
	 */
	FPerihelionTransport PlayingAt(const double Seconds, const double Rate = 1.0)
	{
		FPerihelionTransport Transport;
		Transport.Seconds = Seconds;
		Transport.Rate = Rate;

		return Transport;
	}

	/**
	 * The command that has every LED panel snap from white to black and back once in so many beats.
	 */
	FPerihelionScreens Flashing(const double Beats)
	{
		FPerihelionScreenUse Use;
		FPerihelionScreenLayer& Flash = Use.Layers.AddDefaulted_GetRef();
		Flash.Name = TEXT("Flash");
		Flash.Generator = EPerihelionScreenGenerator::Gradient;
		Flash.Beats = 0.0;
		Flash.Palette = {FPerihelionColor::Hard(FLinearColor::White)};
		Flash.Level.Phaser.Beats = Beats;
		Flash.Level.Phaser.Steps.SetNum(2);
		Flash.Level.Phaser.Steps[0].Value = 1.0;
		Flash.Level.Phaser.Steps[0].Transition = 0.0;
		Flash.Level.Phaser.Steps[1].Transition = 0.0;

		return {{Use}};
	}

	/**
	 * The command that says whether the viewer has been warned.
	 */
	FPerihelionFlashes Warned(const bool bIsGiven)
	{
		FPerihelionFlashes Command;
		Command.bIsWarningGiven = bIsGiven;

		return Command;
	}

	/**
	 * The light the middle strobe of the field's first row shows, a share of its bar's at full.
	 */
	double MiddleStrobe(const Perihelion::FDesk& Desk)
	{
		using namespace Perihelion;

		return StrobeField::ShareOf(StrobeField::ShownOf(Desk.Frame().Strobes[StrobeColumnCount / 2])) * StrobeCount;
	}

	/**
	 * A fixture entry naming a fixture by its id.
	 */
	FPerihelionFixture FixtureById(const int32 Id, const FPerihelionFixtureParameters& Parameters)
	{
		FPerihelionFixture Fixture;
		Fixture.Id = Id;
		Fixture.Parameters = Parameters;

		return Fixture;
	}

	/**
	 * The command that stores one colour under a name.
	 */
	FPerihelionColorPresets Stored(const FString& Name, const FLinearColor& Color)
	{
		FPerihelionColorPreset Preset;
		Preset.Name = Name;
		Preset.Color.Take(Color);

		return {{Preset}};
	}

	/**
	 * Whether a head's flags are what makes a colour.
	 */
	bool HasFlagsOf(const Perihelion::FFixtureState& Fixture, const FLinearColor& Color)
	{
		const Perihelion::FixtureColor::FFilters Flags = Perihelion::FixtureColor::FiltersFor(Color, Perihelion::Personalities::Profile);

		return Fixture.Cyan == Flags.Cyan && Fixture.Magenta == Flags.Magenta && Fixture.Yellow == Flags.Yellow;
	}

	/**
	 * Programs head 1, the first laser projector, the first strobe, the first
	 * stretch of pixel lines and the wall's highlights to follow a preset.
	 */
	void PointAt(Perihelion::FDesk& Desk, const FString& Preset)
	{
		const FPerihelionColor Color = FPerihelionColor::Following(Preset);
		FPerihelionFixtureParameters Head;
		Head.Color = FPerihelionColors::Hard(Color);
		Desk.SetFixtures({{FixtureById(1, Head)}});
		FPerihelionLaser Laser;
		Laser.Index = 0;
		Laser.Parameters.Color = FPerihelionColors::Hard(Color);
		Desk.SetLasers({{Laser}});
		FPerihelionStrobe Strobe;
		Strobe.Index = 0;
		Strobe.Parameters.Color = Color;
		Desk.SetStrobes({{Strobe}});
		FPerihelionPixelLine Line;
		Line.Parameters.Color = Color;
		Desk.SetPixelLines({{Line}});
		FPerihelionShowParameters Show;
		Show.Screens.Primary = Color;
		Desk.SetShow(Show);
	}

	/**
	 * Whether all that `PointAt` programs shows a colour in the desk's next frame.
	 */
	bool AllShow(const Perihelion::FDesk& Desk, const FLinearColor& Color)
	{
		const Perihelion::FShowFrame Frame = Desk.Targets();
		const int32 Tube = Perihelion::PixelLines::PlaceIn(0, Perihelion::PixelTubesPerLine / 2);

		return HasFlagsOf(Frame.Fixtures[1], Color) && Frame.Lasers[0].Color.Equals(Color) && Frame.Strobes[0].Color.Equals(Color) && Frame.PixelTubes[Tube].Color.Equals(Color) && Frame.Show.Screens.Primary.Equals(Color);
	}

	/**
	 * Parameters that program only a dimmer level.
	 */
	FPerihelionFixtureParameters Dimmed(const double Dimmer)
	{
		FPerihelionFixtureParameters Parameters;
		Parameters.Dimmer = FPerihelionNumbers::Hard(Dimmer);

		return Parameters;
	}

	/**
	 * Whether two heads' channels the score plays are the same, to a millionth.
	 */
	bool IsSame(const Perihelion::FFixtureState& Left, const Perihelion::FFixtureState& Right)
	{
		return FMath::IsNearlyEqual(Left.Pan, Right.Pan, 1e-6) && FMath::IsNearlyEqual(Left.Tilt, Right.Tilt, 1e-6) && FMath::IsNearlyEqual(Left.Dimmer, Right.Dimmer, 1e-6) && FMath::IsNearlyEqual(Left.Cyan, Right.Cyan, 1e-6) &&
			   FMath::IsNearlyEqual(Left.Magenta, Right.Magenta, 1e-6) && FMath::IsNearlyEqual(Left.Yellow, Right.Yellow, 1e-6) && FMath::IsNearlyEqual(Left.Zoom, Right.Zoom, 1e-6) && FMath::IsNearlyEqual(Left.FocusDistance, Right.FocusDistance, 1e-6) &&
			   FMath::IsNearlyEqual(Left.Shutter, Right.Shutter, 1e-6);
	}

	/**
	 * The id of the first head a rail or flown batten carries.
	 */
	int32 FirstHeadOn(const Perihelion::FCarrier& Carrier)
	{
		const TConstArrayView<Perihelion::FRigFixture> Fixtures = Perihelion::RigLayout::Fixtures();

		return Fixtures.IndexOfByPredicate([&Carrier](const Perihelion::FRigFixture& Fixture) {
			return Fixture.Carrier == Carrier;
		});
	}

	/**
	 * The command that stores a screen preset named Dark, whose one layer gives no light.
	 */
	FPerihelionScreenPresets DarkLook()
	{
		FPerihelionScreenLayer Layer;
		Layer.Name = TEXT("Rings");
		Layer.Generator = EPerihelionScreenGenerator::Rings;
		Layer.Level = FPerihelionNumbers::Hard(0.0);
		FPerihelionScreenPreset Preset;
		Preset.Name = TEXT("Dark");
		Preset.Layers = {Layer};

		return {{Preset}};
	}

	/**
	 * The command that shows a screen preset on every LED panel.
	 */
	FPerihelionScreens OnEveryPanel(const FString& Preset)
	{
		FPerihelionScreenUse Use;
		Use.Preset = Preset;

		return {{Use}};
	}

	/**
	 * An SVG ready to be drawn.
	 */
	Perihelion::FScreenDrawings::FShared DrawingOf(const FString& Svg)
	{
		const auto Picture = Perihelion::SvgReader::PictureOf(Svg);

		return MakeShared<const Perihelion::FSvgDrawing>(Perihelion::SvgBuild::DrawingOf(Picture.GetValue()).StealValue());
	}

	/**
	 * The dearest drawing full of lines that is still taken. None where the first is refused.
	 */
	Perihelion::FScreenDrawings::FShared DearestLogo()
	{
		Perihelion::FScreenDrawings::FShared Dearest;

		for (int32 Count = 20; Count <= Perihelion::SvgLimits::Shapes; ++Count)
		{
			FString Lines;

			for (int32 Line = 1; Line <= Count; ++Line)
			{
				Lines += FString::Printf(TEXT("<path fill='none' stroke='#fff' stroke-width='.05' d='M0 %.4fH20'/>"), 10.0 * Line / (Count + 1));
			}

			const auto Picture = Perihelion::SvgReader::PictureOf(FString::Printf(TEXT("<svg viewBox='0 0 20 10'>%s</svg>"), *Lines));
			auto Drawing = Perihelion::SvgBuild::DrawingOf(Picture.GetValue());

			if (Drawing.HasError())
			{
				break;
			}

			const auto Taken = MakeShared<const Perihelion::FSvgDrawing>(Drawing.StealValue());

			// The one with the most lines need not be the dearest: its grid may be another.
			if (!Dearest.IsValid() || Perihelion::SvgCost::PicturesAt(*Taken, {}) >= Perihelion::SvgCost::PicturesAt(*Dearest, {}))
			{
				Dearest = Taken;
			}
		}

		return Dearest;
	}

	/**
	 * What a picture takes a desk, milliseconds.
	 */
	struct FTimes
	{
		/**
		 * One step of the show, by the shorter of two rounds: another program's work makes one longer, never shorter.
		 */
		double Step = 0.0;

		/**
		 * The look ahead at its flashes, beside the game.
		 */
		double LookAhead = 0.0;
	};

	/**
	 * A layer that shows the drawing named Logo with a light running along its
	 * lines: one that stands still would be worked out once and never again.
	 */
	FPerihelionScreenLayer RunningLogo()
	{
		FPerihelionScreenLayer Layer;
		Layer.Generator = EPerihelionScreenGenerator::Drawing;
		Layer.Drawing = TEXT("Logo");
		Layer.Trace.Values = {0.5};
		Layer.Glow.Values = {0.0};

		return Layer;
	}

	/**
	 * How long a step of the desk may take, milliseconds (ADR 0042).
	 */
	constexpr double MostStep = 3.0;

	/**
	 * What the drawing named Logo takes a desk while a layer shows it on every panel, in
	 * as many copies as a stack may have of it. None where the panels do not show it.
	 */
	TOptional<FTimes> TimesOfLogo(const Perihelion::FScreenDrawings::FShared& Logo, const EPerihelionScreenFrame Frame, FPerihelionScreenLayer Layer)
	{
		using namespace Perihelion;

		FPerihelionScreenUse Use;
		Use.Frame = Frame;
		FDesk Desk;
		Desk.SetTransport(PlayingAt(Moment));
		Desk.StoreScreenDrawings({{TEXT("Logo"), Logo}});
		const int32 Pictures = ScreenStackCost::PicturesOf({Layer}, Use, Desk.ScreenDrawings())[0];
		const int32 Layers = FMath::Clamp(ScreenLimits::MostPictures / Pictures, 1, ScreenLimits::MostLayers);

		for (int32 Place = 0; Place < Layers; ++Place)
		{
			Layer.Name = FString::Printf(TEXT("Logo %d"), Place);
			Use.Layers.Add(Layer);
		}

		/**
		 * How long some steps of the show take, seconds.
		 */
		const auto SecondsOf = [&Desk](const int32 Steps) {
			const double Start = FPlatformTime::Seconds();

			for (int32 Step = 0; Step < Steps; ++Step)
			{
				Desk.Advance(1.0 / 60.0);
				Desk.Frame();
			}

			return FPlatformTime::Seconds() - Start;
		};
		constexpr int32 Steps = 60;
		const double Asked = FPlatformTime::Seconds();
		Desk.SetScreens({{Use}});
		Desk.AwaitForecast();
		FTimes Times{.LookAhead = (FPlatformTime::Seconds() - Asked) * 1000.0};

		// It comes in with a beat.
		SecondsOf(Steps);

		if (Desk.Targets().ScreenUses.Num() != 1)
		{
			return {};
		}

		// A machine that is busy with other parts of the tests can only make a step look dearer for a while.
		constexpr int32 Tries = 10;
		Times.Step = MAX_dbl;

		for (int32 Try = 0; Try < Tries && Times.Step >= MostStep; ++Try)
		{
			Times.Step = FMath::Min(Times.Step, SecondsOf(Steps) * 1000.0 / Steps);
		}

		return Times;
	}

	/**
	 * A layer without effects as a command asks for it, every parameter given.
	 */
	FPerihelionScreenLayer AskedFor(const Perihelion::FScreenLayer& Layer)
	{
		FPerihelionScreenLayer Asked;
		Asked.Name = TEXT("Asked");
		Asked.Generator = static_cast<EPerihelionScreenGenerator>(Layer.Generator);

		for (const FLinearColor& Color : Layer.Palette)
		{
			Asked.Palette.Add(FPerihelionColor::Hard(Color));
		}

		Asked.PaletteShift = FPerihelionNumbers::Hard(Layer.PaletteShift);
		Asked.Beats = Layer.Cycle.Beats;
		Asked.Phase = FPerihelionNumbers::Hard(Layer.Cycle.Phase);
		Asked.Direction = static_cast<EPerihelionScreenDirection>(Layer.Cycle.Direction);
		Asked.Curve = static_cast<EPerihelionScreenCurve>(Layer.Cycle.Curve);
		Asked.Count = FPerihelionCounts::Hard(Layer.Count);
		Asked.Detail = FPerihelionCounts::Hard(Layer.Detail);
		Asked.Seed = Layer.Seed;
		Asked.Density = FPerihelionNumbers::Hard(Layer.Density);
		Asked.Width = FPerihelionNumbers::Hard(Layer.Width);
		Asked.Softness = FPerihelionNumbers::Hard(Layer.Softness);
		Asked.Glow = FPerihelionNumbers::Hard(Layer.Glow);
		Asked.Distortion = FPerihelionNumbers::Hard(Layer.Distortion);
		Asked.First = FPerihelionNumbers::Hard(Layer.First);
		Asked.Second = FPerihelionNumbers::Hard(Layer.Second);
		Asked.Contrast = FPerihelionNumbers::Hard(Layer.Contrast);
		Asked.PositionAcross = FPerihelionNumbers::Hard(Layer.Place.Position.X);
		Asked.PositionUp = FPerihelionNumbers::Hard(Layer.Place.Position.Y);
		Asked.Scale = FPerihelionNumbers::Hard(Layer.Place.Scale);
		Asked.Stretch = FPerihelionNumbers::Hard(Layer.Place.Stretch);
		Asked.Rotation = FPerihelionNumbers::Hard(Layer.Place.Rotation);
		Asked.bIsMirroredAcross = Layer.bIsMirroredAcross;
		Asked.bIsMirroredUp = Layer.bIsMirroredUp;
		Asked.RepeatAcross = FPerihelionCounts::Hard(Layer.RepeatAcross);
		Asked.RepeatUp = FPerihelionCounts::Hard(Layer.RepeatUp);
		Asked.Segments = FPerihelionCounts::Hard(Layer.Segments);
		Asked.Blend = static_cast<EPerihelionScreenBlend>(Layer.Blend);
		Asked.Level = FPerihelionNumbers::Hard(Layer.Level);

		return Asked;
	}

	/**
	 * Has a desk hold a picture on every second LED panel that swells once
	 * in two beats, from a colour preset named House to the palette's key.
	 */
	void ShowHouse(Perihelion::FDesk& Desk)
	{
		FPerihelionScreens Command = Flashing(2.0);
		FPerihelionScreenUse& Use = Command.Uses[0];
		Use.Selection.Every = 2;
		Use.Layers[0].Palette = {FPerihelionColor::Following(TEXT("House")), FPerihelionColor::Following(TEXT("Key"))};
		Desk.SetColorPresets(Stored(TEXT("House"), FLinearColor(1.0f, 0.25f, 0.5f)));
		Desk.SetScreens(Command);
	}

	/**
	 * Whether two desks show the same light, to the bit: the panels', the exposures
	 * that ride on it, the heads' and what the limit on flicker left out.
	 */
	bool IsLitAlike(const Perihelion::FDesk& Left, const Perihelion::FDesk& Right)
	{
		const Perihelion::FShowFrame One = Left.Frame();
		const Perihelion::FShowFrame Other = Right.Frame();

		return One.Picture == Other.Picture && One.OpenStops == Other.OpenStops && One.Fixtures == Other.Fixtures && Left.State().FlashesHeldBack == Right.State().FlashesHeldBack && Left.State().bAreScreensHeldBack == Right.State().bAreScreensHeldBack;
	}
}

/**
 * The stage's lighting desk under its commands: the transport, what the programmer holds over playback and lets go of,
 * and the View. The heads' and hoists' own movement has its specs (`HeadMechanicsSpec`, `HoistMechanicsSpec`).
 */
BEGIN_DEFINE_SPEC(FDeskSpec, "Perihelion.Desk", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The cases of what the LED panels are programmed to show.
 */
void DefineScreens();

/**
 * The cases of the trusses, the lasers, a release and the View.
 */
void DefineRigAndView();
END_DEFINE_SPEC(FDeskSpec)

void FDeskSpec::Define()
{
	using namespace Perihelion;

	DefineScreens();
	DefineRigAndView();

	Describe(TEXT("transport"), [this]() {
		It(TEXT("opens 2.8 s in, playing at 128 BPM"), [this]() {
			const FDesk Desk;
			const FPerihelionStageState State = Desk.State();

			TestEqual(TEXT("Seconds"), State.Seconds, 2.8, Millisecond);
			TestTrue(TEXT("Playing"), State.bIsPlaying);
			TestEqual(TEXT("Tempo"), State.Tempo, 128.0, Millisecond);
		});

		It(TEXT("plays on by the real time times the rate and counts the beats"), [this]() {
			FDesk Desk;
			FPerihelionTransport Transport;
			Transport.Seconds = 10.0;
			Transport.Rate = 0.5;
			Desk.SetTransport(Transport);
			Desk.Advance(0.4);

			TestEqual(TEXT("Seconds"), Desk.Seconds(), 10.2, Millisecond);
			TestEqual(TEXT("Beat"), Desk.State().Beat, 21.76, Millisecond);
			TestEqual(TEXT("Tempo"), Desk.State().Tempo, 64.0, Millisecond);
		});

		It(TEXT("steps at most half a second when the game thread hitches"), [this]() {
			FDesk Desk;
			Desk.SetTransport(FPerihelionTransport{});
			Desk.Advance(3.0);

			TestEqual(TEXT("Seconds"), Desk.Seconds(), 3.3, Millisecond);
		});

		It(TEXT("loops after 90 s, and wraps a moment outside the timeline into it"), [this]() {
			FDesk Desk;
			FPerihelionTransport Transport;
			Transport.Seconds = 89.9;
			Desk.SetTransport(Transport);
			Desk.Advance(0.3);

			TestEqual(TEXT("Looped"), Desk.Seconds(), 0.2, Millisecond);

			Desk.SetTransport(HeldAt(-5.0));

			TestEqual(TEXT("Wrapped"), Desk.Seconds(), 85.0, Millisecond);
		});

		It(TEXT("holds a held transport where it stands"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(45.46));
			Desk.Advance(0.25);

			TestEqual(TEXT("Seconds"), Desk.Seconds(), 45.46, Millisecond);
			TestFalse(TEXT("Playing"), Desk.State().bIsPlaying);
		});

		It(TEXT("halts the show at a rate of 0"), [this]() {
			FDesk Desk;
			FPerihelionTransport Transport;
			Transport.Seconds = 20.0;
			Transport.Rate = 0.0;
			Desk.SetTransport(Transport);

			// The heads and the Views' exposures still come to rest on what the halted show asks, on the world's time.
			for (int32 Step = 0; Step < 40; ++Step)
			{
				Desk.Advance(0.5);
			}

			const uint64 Revision = Desk.Revision();
			Desk.Advance(0.25);

			TestEqual(TEXT("Seconds"), Desk.Seconds(), 20.0, Millisecond);
			TestEqual(TEXT("No new frame once they rest"), Desk.Revision(), Revision);
		});

		It(TEXT("jumps 1.25 s into the next act, from the last act to the first"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(20.0));
			Desk.NextAct();

			TestEqual(TEXT("Next act"), Desk.Seconds(), 31.25, Millisecond);
			TestEqual(TEXT("Act"), Desk.State().Act, 2);
			TestFalse(TEXT("Still held"), Desk.State().bIsPlaying);

			Desk.SetTransport(HeldAt(80.0));
			Desk.NextAct();

			TestEqual(TEXT("First act"), Desk.Seconds(), 1.25, Millisecond);
		});
	});

	Describe(TEXT("flash warning"), [this]() {
		It(TEXT("holds the show where it is until it is given, and plays it on from there"), [this]() {
			FDesk Desk;
			Desk.SetFlashes(Warned(false));
			const uint64 Asked = Desk.Revision();
			Desk.Advance(0.4);

			TestEqual(TEXT("Seconds while it stands"), Desk.Seconds(), 2.8, Millisecond);
			TestFalse(TEXT("Playing while it stands"), Desk.State().bIsPlaying);
			TestFalse(TEXT("Given while it stands"), Desk.State().bIsFlashWarningGiven);

			Desk.SetFlashes(Warned(false));
			Desk.SetFlashes(Warned(true));
			Desk.Advance(0.4);

			TestEqual(TEXT("Seconds once it is given, though it was asked for twice"), Desk.Seconds(), 3.2, Millisecond);
			TestTrue(TEXT("Playing"), Desk.State().bIsPlaying);
			TestTrue(TEXT("Given"), Desk.State().bIsFlashWarningGiven);
			TestTrue(TEXT("The frame changes with it"), Desk.Revision() > Asked);
		});

		It(TEXT("leaves a held show held once it is given, and a capture's moment frozen"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			Desk.SetFlashes(Warned(false));
			Desk.SetFlashes(Warned(true));
			Desk.Advance(0.4);

			TestEqual(TEXT("Seconds"), Desk.Seconds(), Moment, Millisecond);
			TestFalse(TEXT("Playing"), Desk.State().bIsPlaying);

			Desk.Freeze();
			Desk.SetFlashes(Warned(false));
			const uint64 Frozen = Desk.Revision();
			Desk.Advance(0.4);
			TestEqual(TEXT("Nothing moves while it stands"), Desk.Revision(), Frozen);
			Desk.SetFlashes(Warned(true));
			const uint64 Given = Desk.Revision();
			Desk.Advance(0.4);
			TestEqual(TEXT("Nor once it is given"), Desk.Revision(), Given);
		});

		It(TEXT("does as a client's transport says meanwhile, and leaves that as it is once it is given"), [this]() {
			FDesk Desk;
			Desk.SetFlashes(Warned(false));
			Desk.SetTransport(HeldAt(Moment));
			Desk.SetFlashes(Warned(true));
			Desk.Advance(0.4);
			TestEqual(TEXT("Held by the client"), Desk.Seconds(), Moment, Millisecond);

			Desk.SetFlashes(Warned(false));
			FPerihelionTransport Playing;
			Playing.Seconds = Moment;
			Desk.SetTransport(Playing);
			Desk.Advance(0.4);
			TestEqual(TEXT("Played by the client"), Desk.Seconds(), Moment + 0.4, Millisecond);
			TestFalse(TEXT("Still not given"), Desk.State().bIsFlashWarningGiven);
		});

		It(TEXT("softens the flashes until it is given, whatever the viewer chose, and then as the viewer chose"), [this]() {
			FDesk Desk;
			Desk.SetFlashes(Warned(false));
			FPerihelionTransport Playing;
			Playing.Seconds = 44.9;
			Desk.SetTransport(Playing);
			double Brightest = 0.0;

			// The flames of the drop are a flash, softened or not,
			// and the limit lets the next one pass 334 ms after it.
			while (Desk.Seconds() < 45.5)
			{
				Desk.Advance(1.0 / 60.0);
				Brightest = FMath::Max(Brightest, MiddleStrobe(Desk));
			}

			TestTrue(FString::Printf(TEXT("%.3f of full at the drop"), Brightest), Brightest > 0.0 && Brightest <= 0.0501);
			TestFalse(TEXT("The viewer chose nothing"), Desk.State().bAreFlashesSoftened);

			Desk.SetFlashes(Warned(true));
			Desk.SetTransport(HeldAt(45.0));
			TestTrue(TEXT("The hit flashes for a viewer who was warned"), MiddleStrobe(Desk) > 0.9);
		});

		It(TEXT("keeps a field a command leaves out"), [this]() {
			FDesk Desk;
			FPerihelionFlashes Softened;
			Softened.bAreSoftened = true;
			Desk.SetFlashes(Softened);
			Desk.SetFlashes(Warned(false));

			TestTrue(TEXT("Still softened"), Desk.State().bAreFlashesSoftened);
			Desk.SetFlashes(Softened);
			TestFalse(TEXT("Still not given"), Desk.State().bIsFlashWarningGiven);
		});
	});

	Describe(TEXT("show"), [this]() {
		It(TEXT("plays the score untouched until the Director programs something"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));

			const FShowFrame Frame = Desk.Targets();
			const FShowFrame Playback = Score::FrameAt(Moment);

			TestTrue(TEXT("Head"), IsSame(Frame.Fixtures[7], Playback.Fixtures[7]));
			TestEqual(TEXT("Rail"), Frame.Rails[3].Height, Playback.Rails[3].Height, Millisecond);
			TestTrue(TEXT("Laser"), Frame.Lasers[0] == Playback.Lasers[0]);
			TestTrue(TEXT("Primary"), Frame.Show.Palette.Primary.Equals(Playback.Show.Palette.Primary));
			TestTrue(TEXT("Source"), Desk.State().ControlSource == EPerihelionControlSource::Playback);
		});

		It(TEXT("lays the programmed fields over the score's state, keeps what a later command leaves out, and makes a colour opaque"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			FPerihelionShowParameters First;
			First.Clock.Act = 5;
			First.Palette.Primary = FPerihelionColor::Hard(FLinearColor(1.0f, 0.5f, 0.0f, 0.2f));
			Desk.SetShow(First);
			FPerihelionShowParameters Second;
			Second.Palette.Secondary = FPerihelionColor::Hard(FLinearColor::Blue);
			Desk.SetShow(Second);

			const FShowFrame Frame = Desk.Targets();

			TestEqual(TEXT("Act"), Frame.Show.Clock.Act, 5);
			TestTrue(TEXT("Primary kept and opaque"), Frame.Show.Palette.Primary.Equals(FLinearColor(1.0f, 0.5f, 0.0f, 1.0f)));
			TestTrue(TEXT("Secondary"), Frame.Show.Palette.Secondary.Equals(FLinearColor(0.0f, 0.0f, 1.0f, 1.0f)));
			TestEqual(TEXT("Beat still the score's"), Frame.Show.Clock.Beat, 34.667, Millisecond);
			TestEqual(TEXT("Act reported"), Desk.State().Act, 5);
			TestTrue(TEXT("Show source"), Desk.State().ShowSource == EPerihelionControlSource::Programmer);
			TestTrue(TEXT("Fixtures source"), Desk.State().FixturesSource == EPerihelionControlSource::Playback);
		});

		It(TEXT("plays the act of the moment while no act is programmed"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(64.0));

			TestEqual(TEXT("Act"), Desk.Targets().Show.Clock.Act, 4);
			TestEqual(TEXT("Reported act"), Desk.State().Act, 4);
		});

		It(TEXT("crosses into the next act over an act's last bar, but plays an act programmed without its beat on"), [this]() {
			// Beat 63.8: the breakdown leaves the back row out, the build it crosses into opens on it.
			constexpr double LastBeat = 29.90625;

			/**
			 * The output of the brightest head of the back row as the desk asks for it, 0 to 1.
			 */
			const auto BrightestOfBackRow = [](const FDesk& Desk) {
				const FShowFrame Frame = Desk.Targets();
				double Brightest = 0.0;

				for (int32 Id = 195; Id < 224; ++Id)
				{
					Brightest = FMath::Max(Brightest, RigLights::Output(Frame.Fixtures[Id]));
				}

				return Brightest;
			};
			FDesk Desk;
			Desk.SetTransport(HeldAt(LastBeat));
			TestTrue(FString::Printf(TEXT("Crossing, %.4f"), BrightestOfBackRow(Desk)), BrightestOfBackRow(Desk) > 0.015);

			FPerihelionShowParameters Show;
			Show.Clock.Act = 1;
			Desk.SetShow(Show);
			TestEqual(TEXT("The act held"), BrightestOfBackRow(Desk), 0.0);

			Show.Clock.Beat = 63.8;
			Desk.SetShow(Show);
			TestTrue(FString::Printf(TEXT("The act and its beat programmed, %.4f"), BrightestOfBackRow(Desk)), BrightestOfBackRow(Desk) > 0.015);
		});

		It(TEXT("opens a cue the Director levels by hand at once, its heads lit and in the cue's position, where the score's own cue is still marking them in the dark"), [this]() {
			// Beat 4, four beats before the opening's first cue: the apron is dark and on its way.
			FDesk Desk;
			Desk.SetTransport(HeldAt(1.875));
			TestEqual(TEXT("An apron head marking"), Desk.Targets().Fixtures[27].Dimmer, 0.0, Millisecond);

			FPerihelionShowParameters Show;
			Show.Cue.Cue.Focus = EPerihelionCueFocus::Blade;
			Show.Cue.Level = 1.0;
			Desk.SetShow(Show);

			// The blade stands at the start of its cut, at house left.
			const FFixtureState Head = Desk.Targets().Fixtures[27];
			const FVector Aim = FixtureAim::Direction(EMounting::Upright, 0.0, {Head.Pan, Head.Tilt});
			TestTrue(FString::Printf(TEXT("Lit at %.3f"), RigLights::Output(Head)), RigLights::Output(Head) > 0.1);
			TestTrue(FString::Printf(TEXT("Aimed at %s"), *Aim.ToString()), Aim.Equals(FVector(-0.62, 1.0, 0.8).GetSafeNormal(), 0.002));
		});

		It(TEXT("runs the LED walls at their show level until the Director sets their master level"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));

			TestEqual(TEXT("Playback's level"), Desk.Targets().Show.Screens.WallLevel, WallLevelIndoors, 1e-9);

			FPerihelionShowParameters Show;
			Show.Screens.WallLevel = 0.4;
			Desk.SetShow(Show);

			TestEqual(TEXT("Programmed level"), Desk.Targets().Show.Screens.WallLevel, 0.4, 1e-9);

			Desk.Release({{EPerihelionChannel::Show}});

			TestEqual(TEXT("Released level"), Desk.Targets().Show.Screens.WallLevel, WallLevelIndoors, 1e-9);
		});

		It(TEXT("runs an effect fired at a programmed start for as long as it lasts"), [this]() {
			FDesk Desk;
			FPerihelionShowParameters Show;
			Show.Effects.Flames.StartSeconds = 20.0;
			Show.Effects.Flames.DurationSeconds = 1.9;
			Desk.SetShow(Show);
			Desk.SetTransport(HeldAt(20.5));

			const FEffectCue Burning = Desk.Targets().Show.Effects.Flames;

			TestTrue(TEXT("Burning"), Burning.bIsRunning);
			TestEqual(TEXT("Elapsed"), Burning.Elapsed, 0.5, Millisecond);

			Desk.SetTransport(HeldAt(23.0));

			TestFalse(TEXT("Out"), Desk.Targets().Show.Effects.Flames.bIsRunning);
		});

		It(TEXT("plays the same show whichever View is watched"), [this]() {
			// Half a second into the opening's second burst.
			const FShowState Played = Score::StateAt(8.0);

			for (int32 Index = 0; Index < ViewCount; ++Index)
			{
				FDesk Desk;
				Desk.SetTransport(HeldAt(8.0));
				Desk.SetView({.View = static_cast<EPerihelionView>(Index)});
				const FShowState Shown = Desk.Targets().Show;

				TestEqual(FString::Printf(TEXT("View %d's key colour"), Index), Shown.Palette.Primary, Played.Palette.Primary);
				TestTrue(FString::Printf(TEXT("View %d's flames"), Index), Shown.Effects.Flames.bIsRunning);
			}
		});
	});

	Describe(TEXT("fixtures"), [this]() {
		It(TEXT("programs a head by its id, and only the channels the command sets"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			FPerihelionFixtureParameters Parameters;
			Parameters.Color = FPerihelionColors::Hard(FPerihelionColor::Hard(FLinearColor(0.2f, 0.4f, 1.0f)));
			Desk.SetFixtures({{FixtureById(7, Parameters)}});
			Desk.SetFixtures({{FixtureById(7, Dimmed(0.25))}});

			const FShowFrame Frame = Desk.Targets();
			const FShowFrame Playback = Score::FrameAt(Moment);

			TestEqual(TEXT("Dimmer"), Frame.Fixtures[7].Dimmer, 0.25, Millisecond);
			const FixtureColor::FFilters Flags = FixtureColor::FiltersFor(FLinearColor(0.2f, 0.4f, 1.0f), Personalities::Profile);
			TestTrue(TEXT("Colour kept as its flags"), Frame.Fixtures[7].Cyan == Flags.Cyan && Frame.Fixtures[7].Magenta == Flags.Magenta && Frame.Fixtures[7].Yellow == Flags.Yellow);
			TestEqual(TEXT("Pan still playback's"), Frame.Fixtures[7].Pan, Playback.Fixtures[7].Pan, Millisecond);
			TestTrue(TEXT("Neighbour"), IsSame(Frame.Fixtures[8], Playback.Fixtures[8]));
			TestTrue(TEXT("Fixtures source"), Desk.State().FixturesSource == EPerihelionControlSource::Programmer);
		});

		It(TEXT("programs a head by its group and index, and a whole group without an index"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			FPerihelionFixture Rail;
			Rail.Group = EPerihelionFixtureGroup::Rails;
			Rail.Index = 3;
			Rail.Parameters = Dimmed(0.25);
			FPerihelionFixture Ladders;
			Ladders.Group = EPerihelionFixtureGroup::Ladders;
			Ladders.Parameters = Dimmed(0.75);
			Desk.SetFixtures({{Rail, Ladders}});

			const FShowFrame Frame = Desk.Targets();

			TestEqual(TEXT("Rail head"), Frame.Fixtures[123].Dimmer, 0.25, Millisecond);
			TestEqual(TEXT("First ladder head"), Frame.Fixtures[169].Dimmer, 0.75, Millisecond);
			TestEqual(TEXT("Last ladder head"), Frame.Fixtures[194].Dimmer, 0.75, Millisecond);
			TestTrue(TEXT("Back row"), IsSame(Frame.Fixtures[195], Score::FrameAt(Moment).Fixtures[195]));
		});

		It(TEXT("lets a later entry win and skips an entry that names no head"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			FPerihelionFixture Outside;
			Outside.Group = EPerihelionFixtureGroup::Apron;
			Outside.Index = 55;
			Outside.Parameters = Dimmed(0.5);
			Desk.SetFixtures({{FixtureById(0, Dimmed(0.1)), FixtureById(0, Dimmed(0.9)), FixtureById(FixtureCount, Dimmed(0.5)), Outside}});

			const FShowFrame Frame = Desk.Targets();

			TestEqual(TEXT("Later wins"), Frame.Fixtures[0].Dimmer, 0.9, Millisecond);
			TestTrue(TEXT("Not the next group's first"), IsSame(Frame.Fixtures[55], Score::FrameAt(Moment).Fixtures[55]));
		});

		It(TEXT("sets every channel as programmed"), [this]() {
			FDesk Desk;
			FPerihelionFixtureParameters Parameters;
			Parameters.Pan = FPerihelionNumbers::Hard(-250.0);
			Parameters.Tilt = FPerihelionNumbers::Hard(35.0);
			Parameters.MoveSpeed = FPerihelionNumbers::Hard(0.4);
			Parameters.Dimmer = FPerihelionNumbers::Hard(0.75);
			Parameters.Shutter = FPerihelionNumbers::Hard(0.25);
			Parameters.ShutterMode = EPerihelionShutterMode::PulseOpen;
			Parameters.StrobeRate = FPerihelionNumbers::Hard(7.5);
			Parameters.Cyan = FPerihelionNumbers::Hard(0.1);
			Parameters.Magenta = FPerihelionNumbers::Hard(0.2);
			Parameters.Yellow = FPerihelionNumbers::Hard(0.3);
			Parameters.Cto = FPerihelionNumbers::Hard(0.4);
			Parameters.ColorWheel = FPerihelionNumbers::Hard(2.5);
			Parameters.Zoom = FPerihelionNumbers::Hard(12.0);
			Parameters.FocusDistance = FPerihelionNumbers::Hard(14.0);
			Parameters.Iris = FPerihelionNumbers::Hard(0.6);
			Parameters.LightFrost = FPerihelionNumbers::Hard(0.7);
			Parameters.HeavyFrost = FPerihelionNumbers::Hard(0.8);
			Parameters.RotatingGobo = FPerihelionCounts::Hard(4);
			Parameters.RotatingGoboAngle = FPerihelionNumbers::Hard(45.0);
			Parameters.RotatingGoboSpeed = FPerihelionNumbers::Hard(-90.0);
			Parameters.StaticGobo = FPerihelionNumbers::Hard(3.5);
			Parameters.StaticGoboSpeed = FPerihelionNumbers::Hard(0.5);
			Parameters.AnimationWheel = FPerihelionNumbers::Hard(0.9);
			Parameters.AnimationWheelSpeed = FPerihelionNumbers::Hard(30.0);
			Parameters.Prism = EPerihelionPrism::Linear;
			Parameters.PrismAngle = FPerihelionNumbers::Hard(15.0);
			Parameters.PrismSpeed = FPerihelionNumbers::Hard(20.0);
			Parameters.Framing.SetNum(3);
			Parameters.Framing[0].Insertion = FPerihelionNumbers::Hard(0.3);
			Parameters.Framing[2].Angle = FPerihelionNumbers::Hard(-20.0);
			Parameters.FramingRotation = FPerihelionNumbers::Hard(40.0);
			Desk.SetFixtures({{FixtureById(1, Parameters)}});

			const FFixtureState Fixture = Desk.Targets().Fixtures[1];
			const FFixtureState Unset;

			TestEqual(TEXT("Pan"), Fixture.Pan, -250.0);
			TestEqual(TEXT("Tilt"), Fixture.Tilt, 35.0);
			TestEqual(TEXT("MoveSpeed"), Fixture.MoveSpeed, 0.4);
			TestEqual(TEXT("Dimmer"), Fixture.Dimmer, 0.75);
			TestEqual(TEXT("Shutter"), Fixture.Shutter, 0.25);
			TestTrue(TEXT("ShutterMode"), Fixture.ShutterMode == EShutterMode::PulseOpen);
			TestEqual(TEXT("StrobeRate"), Fixture.StrobeRate, 7.5);
			TestEqual(TEXT("Cyan"), Fixture.Cyan, 0.1);
			TestEqual(TEXT("Magenta"), Fixture.Magenta, 0.2);
			TestEqual(TEXT("Yellow"), Fixture.Yellow, 0.3);
			TestEqual(TEXT("Cto"), Fixture.Cto, 0.4);
			TestEqual(TEXT("ColorWheel"), Fixture.ColorWheel, 2.5);
			TestEqual(TEXT("Zoom"), Fixture.Zoom, 12.0);
			TestEqual(TEXT("FocusDistance"), Fixture.FocusDistance, 14.0);
			TestEqual(TEXT("Iris"), Fixture.Iris, 0.6);
			TestEqual(TEXT("LightFrost"), Fixture.LightFrost, 0.7);
			TestEqual(TEXT("HeavyFrost"), Fixture.HeavyFrost, 0.8);
			TestEqual(TEXT("RotatingGobo"), Fixture.RotatingGobo, 4);
			TestEqual(TEXT("RotatingGoboAngle"), Fixture.RotatingGoboAngle, 45.0);
			TestEqual(TEXT("RotatingGoboSpeed"), Fixture.RotatingGoboSpeed, -90.0);
			TestEqual(TEXT("StaticGobo"), Fixture.StaticGobo, 3.5);
			TestEqual(TEXT("StaticGoboSpeed"), Fixture.StaticGoboSpeed, 0.5);
			TestEqual(TEXT("AnimationWheel"), Fixture.AnimationWheel, 0.9);
			TestEqual(TEXT("AnimationWheelSpeed"), Fixture.AnimationWheelSpeed, 30.0);
			TestTrue(TEXT("Prism"), Fixture.Prism == EPrism::Linear);
			TestEqual(TEXT("PrismAngle"), Fixture.PrismAngle, 15.0);
			TestEqual(TEXT("PrismSpeed"), Fixture.PrismSpeed, 20.0);
			TestEqual(TEXT("Top blade in"), Fixture.Framing[0].Insertion, 0.3);
			TestEqual(TEXT("Top blade's angle kept"), Fixture.Framing[0].Angle, Unset.Framing[0].Angle);
			TestEqual(TEXT("Bottom blade turned"), Fixture.Framing[2].Angle, -20.0);
			TestEqual(TEXT("Left blade kept"), Fixture.Framing[3].Insertion, Unset.Framing[3].Insertion);
			TestEqual(TEXT("FramingRotation"), Fixture.FramingRotation, 40.0);
		});

		It(TEXT("lays a selection and a spread over a group as one entry per head would"), [this]() {
			FDesk Ruled;
			Ruled.SetTransport(HeldAt(Moment));
			FDesk Named;
			Named.SetTransport(HeldAt(Moment));
			const FPerihelionColor Red = FPerihelionColor::Hard(FLinearColor::Red);
			const FPerihelionColor Blue = FPerihelionColor::Hard(FLinearColor::Blue);

			// The rear truss, its colours taking turns; a pan across the rails, one place a rail; and the front bank of
			// battens, whose dimmers rise from both ends to the middle.
			FPerihelionFixture Truss;
			Truss.Group = EPerihelionFixtureGroup::RearTruss;
			Truss.Selection.Groups = 2;
			Truss.Parameters.Color.Values = {Red, Blue};
			FPerihelionFixture Rails;
			Rails.Group = EPerihelionFixtureGroup::Rails;
			Rails.Selection.Order = EPerihelionSelectionOrder::Lines;
			Rails.Parameters.Pan.Values = {-60.0, 60.0};
			FPerihelionFixture Bank;
			Bank.Group = EPerihelionFixtureGroup::FlownFront;
			Bank.Selection.Wings = 2;
			Bank.Parameters.Dimmer.Values = {0.0, 1.0};
			Ruled.SetFixtures({{Truss, Rails, Bank}});

			TArray<FPerihelionFixture> Heads;

			for (int32 Index = 0; Index < 65; ++Index)
			{
				FPerihelionFixtureParameters Colour;
				Colour.Color = FPerihelionColors::Hard(Index % 2 == 0 ? Red : Blue);
				Heads.Add(FixtureById(55 + Index, Colour));
			}

			for (int32 Index = 0; Index < 49; ++Index)
			{
				FPerihelionFixtureParameters Turned;
				const int32 Rail = Index / 7;
				Turned.Pan = FPerihelionNumbers::Hard(-60.0 + 20.0 * Rail);
				Heads.Add(FixtureById(120 + Index, Turned));
			}

			for (int32 Index = 0; Index < 48; ++Index)
			{
				FPerihelionFixture Head;
				Head.Group = EPerihelionFixtureGroup::FlownFront;
				Head.Index = Index;
				Head.Parameters = Dimmed(FMath::Min(Index, 47 - Index) / 23.0);
				Heads.Add(Head);
			}

			Named.SetFixtures({Heads});
			const FShowFrame Left = Ruled.Targets();
			const FShowFrame Right = Named.Targets();

			for (int32 Id = 0; Id < FixtureCount; ++Id)
			{
				TestTrue(FString::Printf(TEXT("Head %d"), Id), IsSame(Left.Fixtures[Id], Right.Fixtures[Id]));
			}
		});

		It(TEXT("counts a bank of flown battens from the audience's left"), [this]() {
			FDesk Desk;
			FPerihelionFixture First;
			First.Group = EPerihelionFixtureGroup::FlownFront;
			First.Index = 0;
			First.Parameters = Dimmed(0.123);
			Desk.SetFixtures({{First}});
			const FShowFrame Frame = Desk.Targets();
			double Leftmost = 0.0;
			int32 Id = INDEX_NONE;

			for (int32 Head = 224; Head < 272; ++Head)
			{
				if (RigLayout::Fixtures()[Head].PlanPosition.X < Leftmost)
				{
					Leftmost = RigLayout::Fixtures()[Head].PlanPosition.X;
					Id = Head;
				}
			}

			TestEqual(TEXT("The leftmost head"), Frame.Fixtures[Id].Dimmer, 0.123);
		});

		It(TEXT("holds a colour as the flags that make it, under any flag the same command sets"), [this]() {
			FDesk Desk;
			FPerihelionFixtureParameters Parameters;
			Parameters.Color = FPerihelionColors::Hard(FPerihelionColor::Hard(FLinearColor(1.0f, 0.5f, 0.25f)));
			Parameters.Yellow = FPerihelionNumbers::Hard(0.0);
			Desk.SetFixtures({{FixtureById(1, Parameters)}});

			const FFixtureState Fixture = Desk.Targets().Fixtures[1];
			const FixtureColor::FFilters Flags = FixtureColor::FiltersFor(FLinearColor(1.0f, 0.5f, 0.25f), Personalities::Profile);

			TestEqual(TEXT("Cyan from the colour"), Fixture.Cyan, Flags.Cyan);
			TestEqual(TEXT("Magenta from the colour"), Fixture.Magenta, Flags.Magenta);
			TestEqual(TEXT("Yellow as set"), Fixture.Yellow, 0.0);
		});
	});

	Describe(TEXT("colour presets"), [this]() {
		It(TEXT("are followed by a head, a laser, a strobe, a pixel line and the wall, which show a preset's new colour without their command"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			Desk.SetColorPresets(Stored(TEXT("House"), FLinearColor(1.0f, 0.25f, 0.5f)));
			PointAt(Desk, TEXT("House"));

			TestTrue(TEXT("The colour stored"), AllShow(Desk, FLinearColor(1.0f, 0.25f, 0.5f)));

			Desk.SetColorPresets(Stored(TEXT("house"), FLinearColor(0.25f, 1.0f, 0.5f)));

			TestTrue(TEXT("The new colour, its name in other capitals"), AllShow(Desk, FLinearColor(0.25f, 1.0f, 0.5f)));
			TestEqual(TEXT("Presets stored"), Desk.ColorPresets().Num(), 1);
		});

		It(TEXT("leave the colour they had last where they are removed, for a later one of the name to leave alone"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			Desk.SetColorPresets(Stored(TEXT("House"), FLinearColor(1.0f, 0.25f, 0.5f)));
			PointAt(Desk, TEXT("House"));
			Desk.RemoveColorPresets({{TEXT("House")}});
			Desk.SetColorPresets(Stored(TEXT("House"), FLinearColor::Green));

			TestTrue(TEXT("The colour removed"), AllShow(Desk, FLinearColor(1.0f, 0.25f, 0.5f)));
		});

		It(TEXT("outlive a release, which gives what followed them back to playback"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			Desk.SetColorPresets(Stored(TEXT("House"), FLinearColor::Green));
			PointAt(Desk, TEXT("House"));
			Desk.Release({});

			TestTrue(TEXT("Still stored"), Desk.ColorPresets().IsStored(TEXT("House")));
			TestTrue(TEXT("The head is playback's"), IsSame(Desk.Targets().Fixtures[1], Score::FrameAt(Moment).Fixtures[1]));
			TestTrue(TEXT("The source is playback"), Desk.State().ControlSource == EPerihelionControlSource::Playback);
		});

		It(TEXT("hold the act's key and accent, which a head follows from act to act and under a programmed palette"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			PointAt(Desk, TEXT("Accent"));

			TestTrue(TEXT("The second act's accent"), AllShow(Desk, Score::StateAt(Moment).Palette.Secondary));

			Desk.SetTransport(HeldAt(Moment + 15.0));

			TestTrue(TEXT("The third act's accent"), AllShow(Desk, Score::StateAt(Moment + 15.0).Palette.Secondary));

			FPerihelionShowParameters Show;
			Show.Palette.Secondary = FPerihelionColor::Hard(FLinearColor::Green);
			Desk.SetShow(Show);

			TestTrue(TEXT("The accent programmed"), AllShow(Desk, FLinearColor::Green));
		});

		It(TEXT("swap the palette's two where each names the other"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			FPerihelionShowParameters Show;
			Show.Palette.Primary = FPerihelionColor::Following(TEXT("Accent"));
			Show.Palette.Secondary = FPerihelionColor::Following(TEXT("Key"));
			Desk.SetShow(Show);

			const FShowPalette Playback = Score::StateAt(Moment).Palette;
			const FShowPalette Shown = Desk.Targets().Show.Palette;

			TestTrue(TEXT("The key is playback's accent"), Shown.Primary.Equals(Playback.Secondary));
			TestTrue(TEXT("The accent is playback's key"), Shown.Secondary.Equals(Playback.Primary));
		});

		It(TEXT("are told with the state, the palette's two first"), [this]() {
			FDesk Desk;
			Desk.SetColorPresets(Stored(TEXT("House"), FLinearColor::Green));
			Desk.SetColorPresets(Stored(TEXT("Aisle"), FLinearColor::Red));
			TArray<FString> Names;

			for (const FPerihelionColorPreset& Preset : Desk.State().ColorPresets)
			{
				Names.Add(Preset.Name);
			}

			TestEqual(TEXT("Names"), FString::Join(Names, TEXT(", ")), FString(TEXT("Key, Accent, House, Aisle")));
			TestTrue(TEXT("The colour of one"), Desk.State().ColorPresets[2].Color.Linear().Equals(FLinearColor::Green));
		});

		It(TEXT("take the place of a flag set before them, under one set after"), [this]() {
			FDesk Desk;
			Desk.SetColorPresets(Stored(TEXT("House"), FLinearColor(1.0f, 0.5f, 0.25f)));
			FPerihelionFixtureParameters Yellow;
			Yellow.Yellow = FPerihelionNumbers::Hard(0.0);
			FPerihelionFixtureParameters House;
			House.Color = FPerihelionColors::Hard(FPerihelionColor::Following(TEXT("House")));
			Desk.SetFixtures({{FixtureById(1, Yellow)}});
			Desk.SetFixtures({{FixtureById(1, House)}});

			TestTrue(TEXT("All three flags are the preset's"), HasFlagsOf(Desk.Targets().Fixtures[1], FLinearColor(1.0f, 0.5f, 0.25f)));

			Desk.SetFixtures({{FixtureById(1, Yellow)}});

			TestEqual(TEXT("The flag set after"), Desk.Targets().Fixtures[1].Yellow, 0.0);
		});
	});
}

void FDeskSpec::DefineScreens()
{
	using namespace Perihelion;

	Describe(TEXT("screens"), [this]() {
		It(TEXT("shows a stored preset over the show's picture and gives the panels back on a release, which leaves the preset stored"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			const FLinearColor Before = Desk.Targets().Picture.Mean();
			Desk.SetScreenPresets(DarkLook());
			Desk.SetScreens(OnEveryPanel(TEXT("Dark")));

			TestEqual(TEXT("On the panels"), Desk.Targets().ScreenUses.Num(), 1);
			TestTrue(TEXT("Their light is the preset's"), Desk.Targets().Picture.Mean().IsAlmostBlack());
			TestEqual(TEXT("Told"), Desk.State().Screens.Num(), 1);
			TestTrue(TEXT("As the programmer's"), Desk.State().ScreensSource == EPerihelionControlSource::Programmer);

			Desk.Release({{EPerihelionChannel::Screens}});

			TestEqual(TEXT("None left"), Desk.Targets().ScreenUses.Num(), 0);
			TestTrue(TEXT("The show's light"), Desk.Targets().Picture.Mean().Equals(Before));
			TestEqual(TEXT("Still stored"), Desk.State().ScreenPresets.Num(), 1);
		});

		It(TEXT("shows a stored drawing through its removal, tells only of what is stored and lets go of it once nothing shows it"), [this]() {
			const FScreenDrawings::FShared Mark = DrawingOf(TEXT("<svg viewBox='0 0 8 8'><path id='mark' stroke='red' d='M1 1H7'/></svg>"));
			FPerihelionScreenPresets Sign = DarkLook();
			Sign.Presets[0].Name = TEXT("Sign");
			Sign.Presets[0].Layers[0].Generator = EPerihelionScreenGenerator::Drawing;
			Sign.Presets[0].Layers[0].Drawing = TEXT("logo");
			Sign.Presets[0].Layers[0].Level = {};
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			Desk.StoreScreenDrawings({{TEXT("Logo"), Mark}});
			Desk.SetScreenPresets(Sign);
			Desk.SetScreens(OnEveryPanel(TEXT("Sign")));

			/**
			 * Whether the panels show the drawing.
			 */
			const auto IsShown = [&Desk, &Mark]() {
				const TArray<FScreenUse> Uses = Desk.Targets().ScreenUses;

				return Uses.Num() == 1 && Uses[0].Layers.Num() == 1 && Uses[0].Layers[0].Drawing == Mark;
			};

			TestTrue(TEXT("It is shown"), IsShown());
			const TArray<FPerihelionScreenDrawingState> Told = Desk.State().ScreenDrawings;
			TestTrue(TEXT("It is told of with its elements"), Told.Num() == 1 && Told[0].Name == TEXT("Logo") && Told[0].Elements == TArray<FString>{TEXT("mark")});

			FPerihelionScreenDrawingRemoval Removal;
			Removal.Names = {TEXT("LOGO")};
			Desk.RemoveScreenDrawings(Removal);
			TestTrue(TEXT("It is still shown"), IsShown());
			TestEqual(TEXT("It is no longer told of"), Desk.State().ScreenDrawings.Num(), 0);

			Desk.Release({{EPerihelionChannel::Screens}});
			TestTrue(TEXT("The stored preset keeps it"), Desk.ScreenDrawings().Find(TEXT("Logo")) == Mark);
			Desk.RemoveScreenPresets({{TEXT("Sign")}});
			TestFalse(TEXT("Nothing does then"), Desk.ScreenDrawings().Find(TEXT("Logo")).IsValid());
		});

		It(TEXT("holds back the flashes of a drawing, as it tells beforehand"), [this]() {
			for (const double Beats : {0.25, 8.0})
			{
				FPerihelionScreens Command = Flashing(Beats);
				Command.Uses[0].Frame = EPerihelionScreenFrame::Panel;
				Command.Uses[0].Layers[0].Generator = EPerihelionScreenGenerator::Drawing;
				Command.Uses[0].Layers[0].Drawing = TEXT("Sheet");
				FDesk Desk;
				Desk.SetTransport(PlayingAt(Moment));
				Desk.StoreScreenDrawings({{TEXT("Sheet"), DrawingOf(TEXT("<svg viewBox='0 0 8 8'><rect fill='#fff' width='8' height='8'/></svg>"))}});
				Desk.SetScreens(Command);
				Desk.AwaitForecast();
				const bool bIsHeldBack = Beats < 1.0;
				TestTrue(FString::Printf(TEXT("Told every %.2f beats"), Beats), Desk.State().FlashForecast == (bIsHeldBack ? EPerihelionFlashForecast::SomeHeldBack : EPerihelionFlashForecast::NoneHeldBack));

				for (int32 Step = 0; Step < 440; ++Step)
				{
					Desk.Advance(1.0 / 88.0);
				}

				TestEqual(FString::Printf(TEXT("Held back every %.2f beats"), Beats), Desk.State().FlashesHeldBack > 0, bIsHeldBack);
			}
		});

		It(TEXT("costs the game thread little under the dearest drawings a stack may have"), [this]() {
			const FScreenDrawings::FShared Logo = DearestLogo();

			if (!TestTrue(TEXT("One is dear"), Logo.IsValid()) || !TestEqual(TEXT("The pictures the dearest costs"), SvgCost::PicturesAt(*Logo, {}), FMath::RoundToInt32(SvgCost::MostPictures)))
			{
				return;
			}

			for (const EPerihelionScreenFrame Frame : {EPerihelionScreenFrame::Canvas, EPerihelionScreenFrame::Panel})
			{
				for (const bool bIsLit : {false, true})
				{
					FPerihelionScreenLayer Layer = RunningLogo();
					Layer.Outline.Values = {bIsLit ? 1.0 : 0.0};
					Layer.Glow.Values = {bIsLit ? 1.0 : 0.0};
					const TOptional<FTimes> Times = TimesOfLogo(Logo, Frame, Layer);
					const FString Way = FString::Printf(TEXT("%s, %s"), Frame == EPerihelionScreenFrame::Canvas ? TEXT("One picture for all") : TEXT("Panel by panel"), bIsLit ? TEXT("outlined and glowing") : TEXT("as the file has it"));

					if (TestTrue(Way + TEXT(" is shown"), Times.IsSet()))
					{
						AddInfo(FString::Printf(TEXT("%s: %.3f ms a step, %.0f ms to look ahead"), *Way, Times->Step, Times->LookAhead));
						TestTrue(FString::Printf(TEXT("%s: %.3f ms a step"), *Way, Times->Step), Times->Step < MostStep);
					}
				}
			}
		});

		It(TEXT("costs the game thread little under the longest echoes of a drawing whose every element moves"), [this]() {
			FString Groups;
			FPerihelionScreenLayer Layer = RunningLogo();
			FPerihelionNumbers Moving;
			Moving.Phaser.Beats = 2.0;
			Moving.Phaser.Steps.SetNum(2);
			Moving.Phaser.Steps[0].Value = 1.0;
			Moving.Phaser.Steps[1].Value = 0.0;
			constexpr int32 PartsEach = SvgLimits::Shapes / ScreenLimits::MostElements;

			for (int32 Element = 0; Element < ScreenLimits::MostElements; ++Element)
			{
				Groups += FString::Printf(TEXT("<g id='e%d'>"), Element);

				for (int32 Part = 0; Part < PartsEach; ++Part)
				{
					Groups += FString::Printf(TEXT("<path fill='none' stroke='#fff' stroke-width='.2' d='M%d %dh.6'/>"), Element, Part);
				}

				Groups += TEXT("</g>");
				FPerihelionScreenDrawingElement& Asked = Layer.Elements.AddDefaulted_GetRef();
				Asked.Id = FString::Printf(TEXT("e%d"), Element);
				Asked.Level = Moving;
				Asked.Draw = Moving;
			}

			const auto Picture = SvgReader::PictureOf(FString::Printf(TEXT("<svg viewBox='0 -.5 32 8'>%s</svg>"), *Groups));
			const FScreenDrawings::FShared Logo = MakeShared<const FSvgDrawing>(SvgBuild::DrawingOf(Picture.GetValue()).StealValue());
			TestEqual(TEXT("Its parts"), Logo->Parts.Num(), SvgLimits::Shapes);
			FPerihelionScreenEffect& Echo = Layer.Effects.AddDefaulted_GetRef();
			Echo.Kind = EPerihelionScreenEffectKind::Echo;
			Echo.Count.Values = {8};
			const TOptional<FTimes> Times = TimesOfLogo(Logo, EPerihelionScreenFrame::Panel, Layer);

			if (TestTrue(TEXT("It is shown"), Times.IsSet()))
			{
				AddInfo(FString::Printf(TEXT("Echoes of moving elements: %.3f ms a step, %.0f ms to look ahead"), Times->Step, Times->LookAhead));
				TestTrue(FString::Printf(TEXT("%.3f ms a step"), Times->Step), Times->Step < MostStep);
			}
		});

		It(TEXT("leaves the light as it is where a use shows what the show does there"), [this]() {
			FDesk Desk;
			// The first act, with no cue's graphic and no crossing.
			Desk.SetTransport(HeldAt(2.0));
			const FShowFrame Before = Desk.Frame();
			const FScreenState& Screens = Before.Show.Screens;
			FPerihelionScreenUse Use;

			for (const FScreenLayer& Layer : ScreenPictures::LookOf(Screens.Look, Screens, 1.0))
			{
				TestTrue(TEXT("No effects to ask for"), Layer.Effects.IsEmpty());
				Use.Layers.Add(AskedFor(Layer));
			}

			TestTrue(TEXT("The show gives light"), Before.Picture.Mean().GetLuminance() > 0.0f);

			for (const EPerihelionScreenSurfaces Surfaces : {EPerihelionScreenSurfaces::Rails, EPerihelionScreenSurfaces::Wall, EPerihelionScreenSurfaces::All})
			{
				Use.Surfaces = Surfaces;
				Desk.SetScreens({{Use}});
				TestTrue(FString::Printf(TEXT("Surfaces %d"), static_cast<int32>(Surfaces)), Desk.Frame().Picture.Mean().Equals(Before.Picture.Mean(), 1e-5f));
				TestEqual(TEXT("The walls' level"), Desk.Frame().Show.Screens.WallLevel, Screens.WallLevel, 1e-9);
			}

			Desk.Release({{EPerihelionChannel::Screens}});
			TestTrue(TEXT("Released"), Desk.Frame().Picture.Mean().Equals(Before.Picture.Mean(), 1e-5f));
		});

		It(TEXT("leaves a use its layers as its own where its preset is removed"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			Desk.SetScreenPresets(DarkLook());
			Desk.SetScreens(OnEveryPanel(TEXT("Dark")));
			Desk.RemoveScreenPresets({{TEXT("dark")}});

			TestEqual(TEXT("None stored"), Desk.State().ScreenPresets.Num(), 0);
			TestTrue(TEXT("The light stays"), Desk.Targets().Picture.Mean().IsAlmostBlack());

			if (TestEqual(TEXT("The use stays"), Desk.State().Screens.Num(), 1))
			{
				TestTrue(TEXT("It names none"), Desk.State().Screens[0].Use.Preset.IsEmpty());
				TestEqual(TEXT("Its layers"), Desk.State().Screens[0].Use.Layers.Num(), 1);
			}
		});

		It(TEXT("answers at once that it is looking ahead at a picture that moves, and then tells whether its flashes will be held back, as they are"), [this]() {
			for (const double Beats : {0.25, 1.0, 8.0})
			{
				FDesk Desk;
				Desk.SetTransport(PlayingAt(Moment));

				TestTrue(TEXT("Looking"), Desk.SetScreens(Flashing(Beats)) == EPerihelionFlashForecast::Looking);
				Desk.AwaitForecast();
				const EPerihelionFlashForecast Forecast = Desk.State().FlashForecast;

				for (int32 Step = 0; Step < 440; ++Step)
				{
					Desk.Advance(1.0 / 88.0);
				}

				TestTrue(FString::Printf(TEXT("Every %.2f beats"), Beats), Forecast == (Desk.State().FlashesHeldBack > 0 ? EPerihelionFlashForecast::SomeHeldBack : EPerihelionFlashForecast::NoneHeldBack));
				TestEqual(FString::Printf(TEXT("Held back every %.2f beats"), Beats), Desk.State().FlashesHeldBack > 0, Beats < 1.0);
			}
		});

		It(TEXT("forecasts what a command makes of a picture that runs on as a desk that was asked for both at once does"), [this]() {
			FPerihelionFixtureParameters Lit;
			Lit.Dimmer = FPerihelionNumbers::Hard(0.5);
			const FPerihelionFixtures Heads{{FixtureById(1, Lit)}};

			for (const double Beats : {0.25, 8.0})
			{
				FDesk Overtaken;
				FDesk Fresh;

				for (FDesk* const Desk : {&Overtaken, &Fresh})
				{
					Desk->SetTransport(PlayingAt(Moment));
					Desk->SetScreens(Flashing(Beats));
				}

				// A command every step: each look overtakes the one before it and goes on with what that one drew.
				for (int32 Step = 0; Step < 30; ++Step)
				{
					Overtaken.Advance(FDesk::MechanicsStepSeconds);
					Fresh.Advance(FDesk::MechanicsStepSeconds);
					TestTrue(TEXT("Looking"), Overtaken.SetFixtures(Heads) == EPerihelionFlashForecast::Looking);
				}

				Fresh.SetFixtures(Heads);
				Overtaken.AwaitForecast();
				Fresh.AwaitForecast();

				TestTrue(FString::Printf(TEXT("Every %.2f beats"), Beats), Overtaken.State().FlashForecast == Fresh.State().FlashForecast);
				TestTrue(FString::Printf(TEXT("Every %.2f beats, as it should"), Beats), Fresh.State().FlashForecast == (Beats < 1.0 ? EPerihelionFlashForecast::SomeHeldBack : EPerihelionFlashForecast::NoneHeldBack));
			}
		});

		It(TEXT("keeps its forecast through a command that changes no light, and forecasts anew after a release, a jump, another rate and the softening"), [this]() {
			FDesk Desk;
			Desk.SetTransport(PlayingAt(Moment));
			Desk.SetScreens(Flashing(0.25));
			Desk.AwaitForecast();
			FPerihelionTruss Rail;
			Rail.Parameters.Height = 12.0;
			Desk.SetTrusses({{Rail}, {}});
			Desk.SetView({});
			TestTrue(TEXT("The trusses and the View"), Desk.State().FlashForecast == EPerihelionFlashForecast::SomeHeldBack);

			Desk.SetTransport(PlayingAt(Moment, 0.01));
			Desk.AwaitForecast();
			TestTrue(TEXT("So slow that it cannot flash"), Desk.State().FlashForecast == EPerihelionFlashForecast::NoneHeldBack);
			Desk.SetTransport(PlayingAt(Moment));
			Desk.AwaitForecast();
			TestTrue(TEXT("At its own pace again"), Desk.State().FlashForecast == EPerihelionFlashForecast::SomeHeldBack);
			Desk.SetFlashes(Warned(false));
			TestTrue(TEXT("Standing until the viewer is warned"), Desk.State().FlashForecast == EPerihelionFlashForecast::NoneHeldBack);
			Desk.SetFlashes(Warned(true));
			Desk.AwaitForecast();
			TestTrue(TEXT("Playing on"), Desk.State().FlashForecast == EPerihelionFlashForecast::SomeHeldBack);
			Desk.Release({{EPerihelionChannel::Screens}});
			TestTrue(TEXT("The show's own"), Desk.State().FlashForecast == EPerihelionFlashForecast::NoneHeldBack);

			// The picture comes in with the next phrase, at beat 48, further on than one look reaches.
			FPerihelionScreens Later = Flashing(0.25);
			Later.Uses[0].Crossing.Start = EPerihelionScreenCrossingStart::Phrase;
			Desk.SetScreens(Later);
			Desk.AwaitForecast();
			TestTrue(TEXT("Not yet in"), Desk.State().FlashForecast == EPerihelionFlashForecast::NoneHeldBack);
			Desk.SetTransport(PlayingAt(Moment + 8.0));
			Desk.AwaitForecast();
			TestTrue(TEXT("In, after a jump"), Desk.State().FlashForecast == EPerihelionFlashForecast::SomeHeldBack);
		});

		It(TEXT("warns of a picture that flashes too fast, holds its light back and says so"), [this]() {
			FPerihelionScreens Command = Flashing(0.25);
			FDesk Desk;
			Desk.SetTransport(PlayingAt(Moment));

			TestFalse(TEXT("Not before"), Desk.State().bAreScreensHeldBack);
			Desk.SetScreens(Command);
			Desk.AwaitForecast();
			TestTrue(TEXT("Warned"), Desk.State().FlashForecast == EPerihelionFlashForecast::SomeHeldBack);

			bool bIsHeldBack = false;

			for (int32 Step = 0; Step < 100; ++Step)
			{
				Desk.Advance(0.01);
				bIsHeldBack |= Desk.State().bAreScreensHeldBack;
			}

			TestTrue(TEXT("Held back"), bIsHeldBack);
			Command.Uses[0].Layers[0].Level = FPerihelionNumbers::Hard(1.0);
			TestTrue(TEXT("No warning of one that stands, at once"), Desk.SetScreens(Command) == EPerihelionFlashForecast::NoneHeldBack);
		});

		It(TEXT("shows one picture for a moment, whether the show ran to it or jumped"), [this]() {
			FPerihelionScreens Command = OnEveryPanel(TEXT("Dark"));
			Command.Uses[0].Crossing.Kind = EPerihelionScreenCrossingKind::Cross;
			Command.Uses[0].Crossing.Beats = 8.0;
			FDesk Running;
			FDesk Jumping;

			for (FDesk* const Desk : {&Running, &Jumping})
			{
				Desk->SetTransport(HeldAt(Moment));
				Desk->SetScreenPresets(DarkLook());
				Desk->SetScreens(Command);
			}

			FPerihelionTransport Play;
			Play.Seconds = Moment;
			Running.SetTransport(Play);

			for (int32 Step = 0; Step < 100; ++Step)
			{
				Running.Advance(0.01);
			}

			Jumping.SetTransport(HeldAt(Running.State().Seconds));

			TestTrue(TEXT("On its way"), Running.State().Screens[0].Crossed > 0.1 && Running.State().Screens[0].Crossed < 0.9);
			TestEqual(TEXT("As far"), Jumping.State().Screens[0].Crossed, Running.State().Screens[0].Crossed, 1e-6);
			TestTrue(TEXT("The same light"), Jumping.Targets().Picture.Mean().Equals(Running.Targets().Picture.Mean(), 1e-4f));
		});

		It(TEXT("lights a frozen moment after a change as a desk that never lit it before"), [this]() {
			/**
			 * Tests it for one change, by its name.
			 */
			const auto TestAfter = [this](const FString& Name, const TFunctionRef<void(FDesk&)>& Change) {
				FDesk Lit;
				FDesk New;

				for (FDesk* const Desk : {&Lit, &New})
				{
					Desk->SetTransport(HeldAt(Moment));
					ShowHouse(*Desk);
				}

				Lit.Freeze();
				const FShowFrame Before = Lit.Frame();
				Change(Lit);
				Lit.Freeze();
				Change(New);
				New.Freeze();

				TestTrue(TEXT("After ") + Name, IsLitAlike(Lit, New));
				TestTrue(TEXT("Changed by ") + Name, Lit.Frame().Picture != Before.Picture || Lit.Frame().Fixtures != Before.Fixtures);
			};

			TestAfter(TEXT("another moment"), [](FDesk& Desk) {
				Desk.SetTransport(HeldAt(Moment + 0.7));
			});
			TestAfter(TEXT("another colour of a preset"), [](FDesk& Desk) {
				Desk.SetColorPresets(Stored(TEXT("House"), FLinearColor::Blue));
			});
			TestAfter(TEXT("another key"), [](FDesk& Desk) {
				FPerihelionShowParameters Show;
				Show.Palette.Primary = FPerihelionColor::Hard(FLinearColor::Red);
				Desk.SetShow(Show);
			});
			TestAfter(TEXT("other colours of the show's own picture"), [](FDesk& Desk) {
				FPerihelionShowParameters Show;
				Show.Screens.Primary = FPerihelionColor::Hard(FLinearColor::Green);
				Show.Screens.Secondary = FPerihelionColor::Hard(FLinearColor::Green);
				Desk.SetShow(Show);
			});
			TestAfter(TEXT("a light, and the pictures as they were"), [](FDesk& Desk) {
				Desk.SetFixtures({{FixtureById(1, Dimmed(1.0))}});
			});
		});
	});
}

void FDeskSpec::DefineRigAndView()
{
	using namespace Perihelion;

	Describe(TEXT("trusses"), [this]() {
		It(TEXT("flies a programmed rail and has its heads aim from where it hangs"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			FPerihelionTruss Rail;
			Rail.Index = 3;
			Rail.Parameters.Height = 12.0;
			Rail.Parameters.Tilt = 10.0;
			Desk.SetTrusses({{Rail}, {}});

			const FShowFrame Frame = Desk.Targets();
			const FShowFrame Playback = Score::FrameAt(Moment);
			const int32 Head = FirstHeadOn(FCarrier{ECarrierKind::Rail, 3});

			TestEqual(TEXT("Height"), Frame.Rails[3].Height, 12.0, Millisecond);
			TestEqual(TEXT("Tilt"), Frame.Rails[3].Tilt, 10.0, Millisecond);
			TestEqual(TEXT("Neighbour"), Frame.Rails[2].Height, Playback.Rails[2].Height, Millisecond);
			TestTrue(TEXT("Head aims from where the rail still is"), IsSame(Frame.Fixtures[Head], Playback.Fixtures[Head]));
			TestTrue(TEXT("Trusses source"), Desk.State().TrussesSource == EPerihelionControlSource::Programmer);

			// Half a minute, longer than any way takes the rail from there.
			for (int32 Each = 0; Each < 300; ++Each)
			{
				Desk.Advance(0.1);
			}

			const FShowFrame There = Desk.Targets();
			TestTrue(TEXT("Head aims from the rail as held"), IsSame(There.Fixtures[Head], Score::FixtureAt(There.Show, RigLayout::Fixtures()[Head], There.Rails[3])));
			TestFalse(TEXT("Head moved"), IsSame(There.Fixtures[Head], Playback.Fixtures[Head]));
		});

		It(TEXT("moves the last flown batten and skips an entry past it"), [this]() {
			FDesk Desk;
			FPerihelionTruss Batten;
			Batten.Index = 19;
			Batten.Parameters.Travel = 0.75;
			FPerihelionTruss Outside;
			Outside.Index = 20;
			Outside.Parameters.Travel = 0.5;
			Desk.SetTrusses({{}, {Batten, Outside}});

			TestEqual(TEXT("Travel"), Desk.Targets().Flown[19].Travel, 0.75, Millisecond);
		});
	});

	Describe(TEXT("lasers"), [this]() {
		It(TEXT("programs every channel of a projector's look, and skips one out of range"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			FPerihelionLaser Laser;
			Laser.Index = 1;
			Laser.Parameters.Pattern = EPerihelionLaserPattern::Circle;
			Laser.Parameters.Beams = FPerihelionCounts::Hard(12);
			Laser.Parameters.Pan = FPerihelionNumbers::Hard(-4.0);
			Laser.Parameters.Tilt = FPerihelionNumbers::Hard(7.0);
			Laser.Parameters.Width = FPerihelionNumbers::Hard(20.0);
			Laser.Parameters.Height = FPerihelionNumbers::Hard(15.0);
			Laser.Parameters.Roll = FPerihelionNumbers::Hard(30.0);
			Laser.Parameters.Fill = FPerihelionNumbers::Hard(0.5);
			Laser.Parameters.Phase = FPerihelionNumbers::Hard(45.0);
			Laser.Parameters.Color = FPerihelionColors::Hard(FPerihelionColor::Hard(FLinearColor(0.0f, 1.0f, 0.25f)));
			Laser.Parameters.Level = FPerihelionNumbers::Hard(0.6);
			FPerihelionLaser Outside;
			Outside.Index = LaserProjectorCount;
			Outside.Parameters.Level = FPerihelionNumbers::Hard(0.0);
			Desk.SetLasers({{Laser, Outside}});

			const FShowFrame Frame = Desk.Targets();
			const FShowFrame Playback = Score::FrameAt(Moment);
			const FLaserState Programmed = {.Pattern = ELaserPattern::Circle, .Beams = 12, .Pan = -4.0, .Tilt = 7.0, .Width = 20.0, .Height = 15.0, .Roll = 30.0, .Fill = 0.5, .Phase = 45.0, .Color = FLinearColor(0.0f, 1.0f, 0.25f, 1.0f), .Level = 0.6};

			TestTrue(TEXT("The projector's look"), Frame.Lasers[1] == Programmed);
			TestTrue(TEXT("The other projector's look"), Frame.Lasers[0] == Playback.Lasers[0]);
			TestEqual(TEXT("Last projector"), Frame.Lasers[LaserProjectorCount - 1].Level, Playback.Lasers[LaserProjectorCount - 1].Level, Millisecond);
			TestTrue(TEXT("Lasers source"), Desk.State().LasersSource == EPerihelionControlSource::Programmer);
		});

		It(TEXT("programs a whole bank, one gap column's two projectors, or one bank's projectors in one gap in place of the index, and nothing for a bank with no projector in the gap"), [this]() {
			/**
			 * The projectors an entry programs on a desk of its own, told by the level of 0.25 the entry gives them.
			 */
			const auto Programmed = [](const FPerihelionLaser& Laser) {
				FDesk Desk;
				Desk.SetTransport(HeldAt(Moment));
				Desk.SetLasers({{Laser}});
				const FShowFrame Frame = Desk.Targets();
				TArray<int32> Indices;

				for (int32 Index = 0; Index < LaserProjectorCount; ++Index)
				{
					if (Frame.Lasers[Index].Level == 0.25)
					{
						Indices.Add(Index);
					}
				}

				return Indices;
			};
			FPerihelionLaser Laser;
			Laser.Index = 7;
			Laser.Parameters.Level = FPerihelionNumbers::Hard(0.25);

			TestEqual(TEXT("The index"), Programmed(Laser), TArray<int32>{7});

			Laser.Bank = EPerihelionLaserBank::Wing;
			TestEqual(TEXT("The wing bank"), Programmed(Laser), TArray<int32>{2, 3});

			Laser.Bank = EPerihelionLaserBank::Gaps;
			TestEqual(TEXT("The gap bank"), Programmed(Laser).Num(), 20);

			Laser.Gap = 9;
			TestEqual(TEXT("The gap bank in gap 9"), Programmed(Laser), TArray<int32>{24, 25});

			Laser.Bank.Reset();
			TestEqual(TEXT("Gap 9"), Programmed(Laser), TArray<int32>{24, 25});

			Laser.Bank = EPerihelionLaserBank::Low;
			TestEqual(TEXT("The low bank in gap 9"), Programmed(Laser).Num(), 0);
		});
	});

	Describe(TEXT("release"), [this]() {
		It(TEXT("clears what the programmer holds on the channels released, and on those only"), [this]() {
			FDesk Desk;
			Desk.SetTransport(HeldAt(Moment));
			FPerihelionShowParameters Show;
			Show.Effects.FlameLevel = 0.5;
			Desk.SetShow(Show);
			Desk.SetFixtures({{FixtureById(3, Dimmed(1.0))}});
			FPerihelionLaser Laser;
			Laser.Parameters.Level = FPerihelionNumbers::Hard(1.0);
			Desk.SetLasers({{Laser}});
			Desk.Release({{EPerihelionChannel::Fixtures}});

			FDesk ShowOnly;
			ShowOnly.SetTransport(HeldAt(Moment));
			ShowOnly.SetShow(Show);
			const FShowFrame Frame = Desk.Targets();

			TestTrue(TEXT("Head back to playback under the programmed show"), IsSame(Frame.Fixtures[3], ShowOnly.Targets().Fixtures[3]));
			TestTrue(TEXT("Fixtures source"), Desk.State().FixturesSource == EPerihelionControlSource::Playback);
			TestEqual(TEXT("Laser kept"), Frame.Lasers[0].Level, 1.0, Millisecond);
			TestEqual(TEXT("Show kept"), Frame.Show.Effects.FlameLevel, 0.5, Millisecond);
			TestTrue(TEXT("Control source"), Desk.State().ControlSource == EPerihelionControlSource::Programmer);
		});

		It(TEXT("releases every channel when it names none"), [this]() {
			FDesk Desk;
			FPerihelionShowParameters Show;
			Show.Clock.Act = 2;
			Desk.SetShow(Show);
			Desk.SetFixtures({{FixtureById(3, Dimmed(1.0))}});
			FPerihelionTruss Rail;
			Rail.Parameters.Height = 12.0;
			Desk.SetTrusses({{Rail}, {}});
			Desk.Release({});

			const FPerihelionStageState State = Desk.State();

			TestEqual(TEXT("Act back to the moment's"), State.Act, 0);
			TestTrue(TEXT("Show"), State.ShowSource == EPerihelionControlSource::Playback);
			TestTrue(TEXT("Fixtures"), State.FixturesSource == EPerihelionControlSource::Playback);
			TestTrue(TEXT("Trusses"), State.TrussesSource == EPerihelionControlSource::Playback);
			TestTrue(TEXT("Control source"), State.ControlSource == EPerihelionControlSource::Playback);
		});

		It(TEXT("keeps what the programmer holds however long the Director is silent"), [this]() {
			FDesk Desk;
			Desk.SetFixtures({{FixtureById(3, Dimmed(0.25))}});

			for (int32 Step = 0; Step < 7200; ++Step)
			{
				Desk.Advance(0.5);
			}

			TestEqual(TEXT("Held"), Desk.Targets().Fixtures[3].Dimmer, 0.25, Millisecond);
		});
	});

	Describe(TEXT("view"), [this]() {
		It(TEXT("opens on the Floor view"), [this]() {
			const FDesk Desk;

			TestTrue(TEXT("View"), Desk.View().View == EPerihelionView::Floor);
			TestEqual(TEXT("Zoom"), Desk.View().Zoom, 1.0, Millisecond);
		});

		It(TEXT("wraps the watcher's turn into a circle and keeps the view through a release"), [this]() {
			FDesk Desk;
			FPerihelionViewCommand View;
			View.View = EPerihelionView::Crane;
			View.Yaw = 400.0;
			View.Pitch = 60.0;
			View.Zoom = 3.0;
			Desk.SetView(View);
			Desk.Release({});

			TestTrue(TEXT("View"), Desk.State().View == EPerihelionView::Crane);
			TestEqual(TEXT("Yaw"), Desk.State().Yaw, 40.0, Millisecond);
			TestEqual(TEXT("Pitch"), Desk.State().Pitch, 60.0, Millisecond);
			TestEqual(TEXT("Zoom"), Desk.State().Zoom, 3.0, Millisecond);
		});
	});
}

#endif
