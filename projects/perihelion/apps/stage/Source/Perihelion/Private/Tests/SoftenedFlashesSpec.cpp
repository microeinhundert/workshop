#include "Misc/AutomationTest.h"

#include "EffectDevices.h"
#include "Flash.h"
#include "PixelLines.h"
#include "RigLights.h"
#include "Score.h"
#include "Screens/ScreenPictures.h"
#include "Stage/Desk.h"
#include "StrobeField.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What a show gives whose flashes are softened (`FPerihelionFlashes::bAreSoftened`):
 * glows in place of the strobe field's flashes, the strobing heads and the strikes,
 * and everything else as in the show that flashes. The numbers are the design sheet's.
 */
BEGIN_DEFINE_SPEC(FSoftenedFlashesSpec, "Perihelion.SoftenedFlashes", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A frame of these specs, seconds.
 */
static constexpr double Frame = 1.0 / 60.0;

/**
 * The most light of a softened flash, a share of the light's own full.
 */
static constexpr double MostLight = 0.05;

/**
 * How fast a softened light swells, shares of its own full a second.
 */
static constexpr double SwellASecond = 0.2;

/**
 * As close as two sums of light are the same.
 */
static constexpr double Close = 1e-6;

/**
 * A quiet moment of the show, seconds: the breakdown, whose strobe field is dark.
 */
static constexpr double QuietSeconds = 20.0;

/**
 * The drop's first beat, seconds: the strobe field's first hit, the gap columns' and the pixel lines' strike.
 */
static constexpr double DropSeconds = 45.0;

/**
 * A transport at a moment that holds or plays.
 */
static FPerihelionTransport At(const double Seconds, const bool bIsPlaying)
{
	FPerihelionTransport Transport;
	Transport.Seconds = Seconds;
	Transport.bIsPlaying = bIsPlaying;

	return Transport;
}

/**
 * The command that softens the flashes, or lets them flash.
 */
static FPerihelionFlashes Softened(const bool bAreSoftened = true)
{
	FPerihelionFlashes Command;
	Command.bAreSoftened = bAreSoftened;

	return Command;
}

/**
 * A command that programs the whole strobe field alike.
 */
static FPerihelionStrobes Strobing(const EPerihelionStrobeMode Mode, const double Rate)
{
	FPerihelionStrobes Command;
	FPerihelionStrobe& Entry = Command.Strobes.AddDefaulted_GetRef();
	Entry.Parameters.Intensity = 1.0;
	Entry.Parameters.Mode = Mode;
	Entry.Parameters.Rate = Rate;

	return Command;
}

/**
 * A command that sets every head's light, its shutter in a mode at a rate.
 */
static FPerihelionFixtures AllHeads(const double Dimmer, const EPerihelionShutterMode Mode = EPerihelionShutterMode::Steady, const double Rate = 0.0)
{
	FPerihelionFixtures Command;

	for (int32 Id = 0; Id < Perihelion::FixtureCount; ++Id)
	{
		FPerihelionFixture& Head = Command.Fixtures.AddDefaulted_GetRef();
		Head.Id = Id;
		Head.Parameters.Dimmer = FPerihelionNumbers::Hard(Dimmer);
		Head.Parameters.Shutter = FPerihelionNumbers::Hard(1.0);
		Head.Parameters.ShutterMode = Mode;
		Head.Parameters.StrobeRate = FPerihelionNumbers::Hard(Rate);
	}

	return Command;
}

/**
 * A command that shows one colour at a level on every pixel line.
 */
static FPerihelionPixelLines AllLines(const FLinearColor& Color, const double Level)
{
	FPerihelionPixelLines Command;
	FPerihelionPixelLine& Entry = Command.Lines.AddDefaulted_GetRef();
	Entry.Parameters.Source = EPerihelionPixelLineSource::Plain;
	Entry.Parameters.Color = FPerihelionColor::Hard(Color);
	Entry.Parameters.Level = Level;

	return Command;
}

/**
 * The light a strobe shows, a share of its bar's at full.
 */
static double LightOf(const Perihelion::FStrobeState& Strobe)
{
	return Perihelion::StrobeField::ShareOf(Perihelion::StrobeField::ShownOf(Strobe)) * Perihelion::StrobeCount;
}

/**
 * The most light any strobe shows in a frame.
 */
static double BrightestStrobe(const Perihelion::FShowFrame& Shown)
{
	double Brightest = 0.0;

	for (const Perihelion::FStrobeState& Strobe : Shown.Strobes)
	{
		Brightest = FMath::Max(Brightest, LightOf(Strobe));
	}

	return Brightest;
}

/**
 * The light a head shows, a share of its own at full.
 */
static double LightOf(const Perihelion::FFixtureState& Head)
{
	return Perihelion::RigLights::Output(Head) * Head.Flashed;
}

/**
 * The light a head shows, or a pixel line, which are counted after the heads.
 */
static double LightAt(const Perihelion::FShowFrame& Shown, const int32 Place)
{
	return Place < Perihelion::FixtureCount ? LightOf(Shown.Fixtures[Place]) : Perihelion::PixelLines::ShareOf(Shown, Place - Perihelion::FixtureCount);
}

/**
 * The most light any head shows in a frame.
 */
static double BrightestHead(const Perihelion::FShowFrame& Shown)
{
	double Brightest = 0.0;

	for (const Perihelion::FFixtureState& Head : Shown.Fixtures)
	{
		Brightest = FMath::Max(Brightest, LightOf(Head));
	}

	return Brightest;
}

/**
 * The light of the heads, the strobes and the pixel lines together, each system's at full as 1.
 */
static double RoomOf(const Perihelion::FShowFrame& Shown)
{
	double Light = 0.0;

	for (const Perihelion::FFixtureState& Head : Shown.Fixtures)
	{
		Light += LightOf(Head) / Perihelion::FixtureCount;
	}

	for (const Perihelion::FStrobeState& Strobe : Shown.Strobes)
	{
		Light += LightOf(Strobe) / Perihelion::StrobeCount;
	}

	for (int32 Line = 0; Line < Perihelion::PixelLineCount; ++Line)
	{
		Light += Perihelion::PixelLines::ShareOf(Shown, Line);
	}

	return Light;
}

/**
 * How far the room's light rises at most within the shortest time two flashes may stand apart, over the whole loop.
 */
static double LargestRise(const bool bAreSoftened)
{
	Perihelion::FDesk Desk;
	Desk.SetFlashes(Softened(bAreSoftened));
	Desk.SetTransport(At(0.0, true));
	const int32 Window = FMath::CeilToInt32(Perihelion::FlashLimits::LeastSeconds / Frame);
	TArray<double> Lights;
	double Largest = 0.0;

	for (int32 Step = 0; Step * Frame < Perihelion::Score::LoopSeconds; ++Step)
	{
		Desk.Advance(Frame);
		Lights.Add(RoomOf(Desk.Frame()));

		for (int32 Before = FMath::Max(0, Step - Window); Before < Step; ++Before)
		{
			Largest = FMath::Max(Largest, Lights[Step] - Lights[Before]);
		}
	}

	return Largest;
}

/**
 * Advances a desk frame by frame for a time and answers the most a measure of its frames gives in it.
 */
static double MostOver(Perihelion::FDesk& Desk, const double Seconds, const TFunctionRef<double(const Perihelion::FShowFrame&)>& Measure)
{
	double Most = 0.0;

	for (int32 Step = 0; Step * Frame < Seconds; ++Step)
	{
		Desk.Advance(Frame);
		Most = FMath::Max(Most, Measure(Desk.Frame()));
	}

	return Most;
}

/**
 * The light a group of LED panels gives in a frame, by its place (`ScreenPictures::BrightnessOf`).
 */
static double PanelsAt(const Perihelion::FShowFrame& Shown, const int32 Group)
{
	return Perihelion::ScreenPictures::BrightnessOf(Shown.Picture.Groups[Group], Shown.Show.Screens.WallLevel);
}

/**
 * A command that shows one plain white on every LED panel, at a level.
 */
static FPerihelionScreens WhiteScreens(const double Level)
{
	FPerihelionScreenUse Use;
	FPerihelionScreenLayer& Layer = Use.Layers.AddDefaulted_GetRef();
	Layer.Name = TEXT("White");
	Layer.Generator = EPerihelionScreenGenerator::Gradient;
	Layer.Beats = 0.0;
	Layer.Palette = {FPerihelionColor::Hard(FLinearColor::White)};
	Layer.Level = FPerihelionNumbers::Hard(Level);

	return {{Use}};
}

/**
 * What of a frame differs from the same frame of a show that flashes, but for how much of their light its heads, its
 * strobes and its pixel lines show; empty where nothing does.
 */
static FString DifferenceOf(Perihelion::FShowFrame Soft, const Perihelion::FShowFrame& Flashing)
{
	for (int32 Id = 0; Id < Perihelion::FixtureCount; ++Id)
	{
		Soft.Fixtures[Id].Flashed = Flashing.Fixtures[Id].Flashed;

		if (!(Soft.Fixtures[Id] == Flashing.Fixtures[Id]))
		{
			return FString::Printf(TEXT("head %d"), Id);
		}
	}

	for (int32 Place = 0; Place < Perihelion::PixelTubeCount; ++Place)
	{
		Soft.PixelTubes[Place].Passed = Flashing.PixelTubes[Place].Passed;
	}

	const auto SoftShots = Perihelion::EffectDevices::ShotsOf(AsConst(Soft.Show.Effects.Devices));
	const auto FlashingShots = Perihelion::EffectDevices::ShotsOf(Flashing.Show.Effects.Devices);

	for (int32 Shot = 0; Shot < Perihelion::EffectDevices::ShotCount; ++Shot)
	{
		if (SoftShots[Shot]->bHasFired != FlashingShots[Shot]->bHasFired || SoftShots[Shot]->SinceFiredSeconds != FlashingShots[Shot]->SinceFiredSeconds)
		{
			return FString::Printf(TEXT("effect device %d"), Shot);
		}
	}

	const TPair<const TCHAR*, bool> Parts[] = {
		{TEXT("the pixel lines"), Soft.PixelTubes == Flashing.PixelTubes},
		{TEXT("the rails"), Soft.Rails == Flashing.Rails},
		{TEXT("the flown battens"), Soft.Flown == Flashing.Flown},
		{TEXT("the lasers"), Soft.Lasers == Flashing.Lasers},
		{TEXT("the exposures"), Soft.OpenStops == Flashing.OpenStops},
		{TEXT("the walls"), Soft.Show.Screens.WallLevel == Flashing.Show.Screens.WallLevel && Soft.Show.Screens.MotifLevel == Flashing.Show.Screens.MotifLevel},
		{TEXT("the clock"), Soft.DeviceSeconds == Flashing.DeviceSeconds && Soft.Show.Clock.Beat == Flashing.Show.Clock.Beat},
		{TEXT("the cue"), Soft.Show.Cue.Level == Flashing.Show.Cue.Level && Soft.Show.RoofBeat == Flashing.Show.RoofBeat},
		{TEXT("the crowd"), Soft.Crowd.Energy == Flashing.Crowd.Energy},
	};

	for (const auto& [Part, bIsSame] : Parts)
	{
		if (!bIsSame)
		{
			return Part;
		}
	}

	return FString();
}

END_DEFINE_SPEC(FSoftenedFlashesSpec)

void FSoftenedFlashesSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The score"), [this]() {
		It(TEXT("shows no strobe brighter than a twentieth of full over the loop, and its hits as a glow that swells within a third of a second and is gone within two of the last"), [this]() {
			FDesk Desk;
			Desk.SetFlashes(Softened());
			Desk.SetTransport(At(0.0, true));
			double Brightest = 0.0;
			double Swollen = 0.0;
			double Left = 1.0;

			while (Desk.Seconds() < 89.9)
			{
				Desk.Advance(Frame);
				const double Now = BrightestStrobe(Desk.Frame());
				Brightest = FMath::Max(Brightest, Now);
				const double SinceDrop = Desk.Seconds() - DropSeconds;
				Swollen = SinceDrop > 0.0 && SinceDrop < 0.334 ? FMath::Max(Swollen, Now) : Swollen;
				// The third hit falls two beats after the first, 15/16
				// s, and the next cue of the field six beats after it.
				Left = SinceDrop > 2.95 && SinceDrop < 3.7 ? FMath::Min(Left, Now) : Left;
			}

			TestTrue(FString::Printf(TEXT("%.4f of full at most"), Brightest), Brightest <= MostLight + Close);
			TestTrue(FString::Printf(TEXT("%.4f of full within a third of a second of the drop"), Swollen), Swollen >= 0.8 * MostLight);
			TestEqual(TEXT("Dark again"), Left, 0.0);
		});

		It(TEXT("never brightens the room by a flash's worth within the time between two flashes, where the show that flashes brightens it by most of the field"), [this]() {
			const double Flashing = LargestRise(false);
			const double Soft = LargestRise(true);

			TestTrue(FString::Printf(TEXT("%.3f with the flashes"), Flashing), Flashing >= 0.85);
			TestTrue(FString::Printf(TEXT("%.3f with them softened"), Soft), Soft < FFlashCount::Swing);
		});

		It(TEXT("plays everything else as the show that flashes does, and every head but the struck ones at the same light, over the loop and across its end"), [this]() {
			FDesk Soft;
			FDesk Flashing;
			Soft.SetFlashes(Softened());

			for (FDesk* const Desk : {&Soft, &Flashing})
			{
				Desk->SetTransport(At(0.0, true));
			}

			int32 StruckHeads = 0;
			int32 StruckLines = 0;
			// Well into the next loop, whose first beat takes over from the last act's.
			constexpr double PastTheEnd = 15.0;

			for (int32 Step = 0; Step * Frame < Score::LoopSeconds + PastTheEnd; ++Step)
			{
				Soft.Advance(Frame);
				Flashing.Advance(Frame);
				const FShowFrame SoftFrame = Soft.Frame();
				const FShowFrame FlashingFrame = Flashing.Frame();

				if (const FString Difference = DifferenceOf(SoftFrame, FlashingFrame); !Difference.IsEmpty())
				{
					AddError(FString::Printf(TEXT("At %.2f s %s differ"), Soft.Seconds(), *Difference));
					return;
				}

				for (int32 Group = 0; Group < PanelGroupCount; ++Group)
				{
					if (PanelsAt(SoftFrame, Group) != PanelsAt(FlashingFrame, Group))
					{
						AddError(FString::Printf(TEXT("At %.2f s panel group %d shows %.4f and not %.4f"), Soft.Seconds(), Group, PanelsAt(SoftFrame, Group), PanelsAt(FlashingFrame, Group)));
						return;
					}
				}

				for (int32 Place = 0; Place < FixtureCount + PixelLineCount; ++Place)
				{
					const double Other = LightAt(FlashingFrame, Place);
					const double Shown = LightAt(SoftFrame, Place);
					const bool bIsSame = Shown == Other;
					StruckHeads += !bIsSame && Place < FixtureCount ? 1 : 0;
					StruckLines += !bIsSame && Place >= FixtureCount ? 1 : 0;
					// The accents fall on beats 96, 104, 112 and 120, 45 s to 56.25 s, and ring out within a second.
					const bool bIsAccented = Soft.Seconds() >= 45.0 && Soft.Seconds() < 57.5;

					if (!bIsSame && (!bIsAccented || Shown > Other))
					{
						AddError(FString::Printf(TEXT("At %.2f s the light %d of the heads and the lines after them shows %.4f and not %.4f"), Soft.Seconds(), Place, Shown, Other));
						return;
					}
				}
			}

			TestTrue(FString::Printf(TEXT("%.2f s of the next loop were played"), Soft.Seconds()), Soft.Seconds() > PastTheEnd - 1.0 && Soft.Seconds() < PastTheEnd + 1.0);
			TestTrue(TEXT("The struck heads are softened"), StruckHeads > 100);
			TestTrue(TEXT("The struck lines are softened"), StruckLines > 100);
		});

		It(TEXT("shows a jump's and a held moment's glow alike however often it is reached"), [this]() {
			TArray<double> Lights;

			for (int32 Run = 0; Run < 2; ++Run)
			{
				FDesk Desk;
				Desk.SetFlashes(Softened());
				Desk.SetTransport(At(DropSeconds + 0.3, false));
				Desk.Freeze();
				Desk.Advance(0.4 * Run);
				Lights.Add(BrightestStrobe(Desk.Frame()));
			}

			TestTrue(FString::Printf(TEXT("%.4f of full in a capture just after the drop"), Lights[0]), Lights[0] >= 0.8 * MostLight && Lights[0] <= MostLight + Close);
			TestEqual(TEXT("The same again"), Lights[1], Lights[0]);
		});
	});

	Describe(TEXT("A client"), [this]() {
		It(TEXT("that flashes the strobe field three times a second, sparkles it or burns it sees an even glow"), [this]() {
			for (const auto& [Mode, Rate] : {TPair<EPerihelionStrobeMode, double>(EPerihelionStrobeMode::Flash, 3.0), {EPerihelionStrobeMode::Sparkle, 0.0}, {EPerihelionStrobeMode::Steady, 0.0}})
			{
				FDesk Desk;
				Desk.SetFlashes(Softened());
				Desk.SetTransport(At(QuietSeconds, false));
				TestTrue(TEXT("The limit leaves nothing out"), Desk.SetStrobes(Strobing(Mode, Rate)) == EPerihelionFlashForecast::NoneHeldBack);
				const double Most = MostOver(Desk, 5.0, BrightestStrobe);
				TestTrue(FString::Printf(TEXT("Mode %d: %.4f of full at most"), static_cast<int32>(Mode), Most), Most <= MostLight + Close && Most >= 0.8 * MostLight);
				TestEqual(TEXT("Nothing left out"), Desk.State().FlashesHeldBack, 0);

				if (Mode != EPerihelionStrobeMode::Sparkle)
				{
					double Least = 1.0;

					for (int32 Step = 0; Step < 120; ++Step)
					{
						Desk.Advance(Frame);
						Least = FMath::Min(Least, BrightestStrobe(Desk.Frame()));
					}

					TestEqual(FString::Printf(TEXT("Mode %d: even"), static_cast<int32>(Mode)), Least, MostLight, Close);
				}
			}
		});

		It(TEXT("that turns a strobing field down sees the glow sink to the weaker flashes, and not to the dark between two of them"), [this]() {
			FPerihelionStrobes Weaker = Strobing(EPerihelionStrobeMode::Flash, 3.0);
			// A strobe's light is the square of its intensity.
			Weaker.Strobes[0].Parameters.Intensity = FMath::Sqrt(0.03);

			// At several moments between two of the strong flashes,
			// so that the hold ends at as many between two weak ones.
			for (const double Seconds : {3.0, 3.1, 3.2, 3.3})
			{
				FDesk Desk;
				Desk.SetFlashes(Softened());
				Desk.SetTransport(At(QuietSeconds, false));
				Desk.SetStrobes(Strobing(EPerihelionStrobeMode::Flash, 3.0));
				MostOver(Desk, Seconds, BrightestStrobe);
				Desk.SetStrobes(Weaker);
				double Least = 1.0;
				double Last = 0.0;

				for (int32 Step = 0; Step < 240; ++Step)
				{
					Desk.Advance(Frame);
					Last = BrightestStrobe(Desk.Frame());
					Least = FMath::Min(Least, Last);
				}

				TestEqual(FString::Printf(TEXT("Turned down after %g s, it sinks to"), Seconds), Last, 0.03, Close);
				TestEqual(FString::Printf(TEXT("Turned down after %g s, and no lower on the way"), Seconds), Least, 0.03, Close);
			}
		});

		It(TEXT("that strobes every head sees them stand open at the glow, whatever their shutters do"), [this]() {
			for (const EPerihelionShutterMode Mode : {EPerihelionShutterMode::Strobe, EPerihelionShutterMode::RandomStrobe, EPerihelionShutterMode::PulseOpen, EPerihelionShutterMode::PulseClose})
			{
				FDesk Desk;
				Desk.SetFlashes(Softened());
				Desk.SetTransport(At(QuietSeconds, false));
				TestTrue(TEXT("The limit leaves nothing out"), Desk.SetFixtures(AllHeads(1.0, Mode, 20.0)) == EPerihelionFlashForecast::NoneHeldBack);
				MostOver(Desk, 3.0, BrightestHead);
				const double Most = MostOver(Desk, 2.0, BrightestHead);
				TestEqual(FString::Printf(TEXT("Mode %d"), static_cast<int32>(Mode)), Most, MostLight, Close);
			}
		});

		It(TEXT("that switches every head on sees them swell by a fifth of full a second up to what it asked for, and go out at once"), [this]() {
			FDesk Desk;
			Desk.SetFlashes(Softened());
			Desk.SetTransport(At(QuietSeconds, false));
			Desk.SetFixtures(AllHeads(0.0));
			MostOver(Desk, 1.0, BrightestHead);
			Desk.SetFixtures(AllHeads(1.0));
			const double AfterASecond = MostOver(Desk, 1.0, BrightestHead);
			TestEqual(TEXT("After a second"), AfterASecond, SwellASecond, 0.01);
			TestEqual(TEXT("At the end"), MostOver(Desk, 4.5, BrightestHead), 1.0, Close);
			Desk.SetFixtures(AllHeads(0.0));
			Desk.Advance(0.05);
			TestEqual(TEXT("Switched off"), BrightestHead(Desk.Frame()), 0.0);
		});

		It(TEXT("that switches the LED panels from black to white sees every group swell, and go dark at once"), [this]() {
			FDesk Desk;
			FDesk Flashing;
			Desk.SetFlashes(Softened());

			for (FDesk* const Each : {&Desk, &Flashing})
			{
				Each->SetTransport(At(QuietSeconds, false));
				Each->SetScreens(WhiteScreens(0.0));
				Each->Advance(1.0);
				Each->SetScreens(WhiteScreens(1.0));
				MostOver(*Each, 1.0, BrightestHead);
			}

			for (int32 Group = 0; Group < PanelGroupCount; ++Group)
			{
				const double Full = PanelsAt(Flashing.Frame(), Group);
				// A fifth of the brightest picture's light, which is what the panels' full is.
				TestEqual(FString::Printf(TEXT("Panel group %d after a second, of %.3f"), Group, Full), PanelsAt(Desk.Frame(), Group), FMath::Min(SwellASecond * 1.39, Full), 0.01);
			}

			TestFalse(TEXT("The limit holds the panels back"), Desk.State().bAreScreensHeldBack);
			Desk.SetScreens(WhiteScreens(0.0));
			Desk.Advance(0.05);

			for (int32 Group = 0; Group < PanelGroupCount; ++Group)
			{
				TestEqual(FString::Printf(TEXT("Panel group %d switched off"), Group), PanelsAt(Desk.Frame(), Group), 0.0);
			}
		});

		It(TEXT("that switches the pixel lines on in a dim colour sees the light of a bright one dimmed as far, a faint one at once and a stronger one as it swells"), [this]() {
			for (const double Dim : {0.05, 0.5})
			{
				FDesk ByColour;
				FDesk ByLevel;

				for (FDesk* const Desk : {&ByColour, &ByLevel})
				{
					Desk->SetFlashes(Softened());
					Desk->SetTransport(At(QuietSeconds, false));
					Desk->SetPixelLines(AllLines(FLinearColor::White, 0.0));
					Desk->Advance(0.5);
				}

				ByColour.SetPixelLines(AllLines(FLinearColor::White * static_cast<float>(Dim), 1.0));
				ByLevel.SetPixelLines(AllLines(FLinearColor::White, Dim));

				for (int32 Step = 0; Step < 180; ++Step)
				{
					ByColour.Advance(Frame);
					ByLevel.Advance(Frame);

					if (!FMath::IsNearlyEqual(PixelLines::ShareOf(ByColour.Frame(), 0), PixelLines::ShareOf(ByLevel.Frame(), 0), Close))
					{
						AddError(FString::Printf(TEXT("Frame %d of a line at %.2f: %f by its colour, %f by its level"), Step, Dim, PixelLines::ShareOf(ByColour.Frame(), 0), PixelLines::ShareOf(ByLevel.Frame(), 0)));
						break;
					}

					if (Step == 1)
					{
						TestEqual(FString::Printf(TEXT("Whether a line at %.2f is all there at once"), Dim), ByColour.Frame().PixelTubes[0].Passed >= 1.0 - Close, Dim < 0.1);
					}
				}
			}
		});

		It(TEXT("that softens the flashes in the middle of one sees it held to the glow at once, and flashes again once it lets them"), [this]() {
			FDesk Desk;
			Desk.SetTransport(At(QuietSeconds, false));
			Desk.SetStrobes(Strobing(EPerihelionStrobeMode::Steady, 0.0));
			Desk.Advance(0.1);
			TestTrue(TEXT("Burning"), BrightestStrobe(Desk.Frame()) >= 1.0 - Close);
			Desk.SetFlashes(Softened());
			Desk.Advance(0.05);
			TestTrue(TEXT("Held"), BrightestStrobe(Desk.Frame()) <= MostLight + Close);
			Desk.SetTransport(At(QuietSeconds + 5.0, false));
			TestTrue(TEXT("Held after a jump"), BrightestStrobe(Desk.Frame()) <= MostLight + Close);
			// The limit on flicker lets the field burn again once it
			// has been dark for as long as two flashes stand apart.
			Desk.Advance(0.4);
			Desk.SetFlashes(Softened(false));
			Desk.Advance(0.05);
			TestTrue(TEXT("Burning again"), BrightestStrobe(Desk.Frame()) >= 1.0 - Close);
		});
	});
}

#endif
