#include "Misc/AutomationTest.h"

#include "EffectDevices.h"
#include "Flash.h"
#include "PerihelionShowParameters.h"
#include "Score.h"
#include "Score/LoadedScore.h"
#include "SmokePlume.h"
#include "Stage/Desk.h"
#include "Stage/FlashCount.h"
#include "StrobeField.h"
#include "Tests/MostWithin.h"
#include "Tests/ScoreExamples.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;
	using ScoreExamples::FrameAtBeat;
	using ScoreExamples::LaneOf;

	/**
	 * As close as two readings of a clock are the same, seconds.
	 */
	constexpr double SameSeconds = 1e-6;

	/**
	 * A Clip of an effect as a document has it, which has no fades, with what its kind may set beside.
	 */
	FString ShotClip(const FString& Id, const double Start, const double Length, const FString& Set = FString())
	{
		return FString::Printf(TEXT(R"({"Id":"%s","bIsChangedByHand":false,"StartBeat":%f,"LengthBeats":%f%s})"), *Id, Start, Length, *Set);
	}

	/**
	 * A Lane of an effect that fires every so many beats, for some beats each time.
	 */
	FString LaneEvery(const TCHAR* const Kind, const double Every, const double Length, const double Until)
	{
		TArray<FString> Clips;

		for (int32 Clip = 0; Clip * Every + Length <= Until; ++Clip)
		{
			Clips.Add(ShotClip(FString::Printf(TEXT("%s-%d"), *FString(Kind).ToLower(), Clip), Clip * Every, Length));
		}

		return LaneOf(FString::Printf(TEXT("\"%s\""), Kind), *FString(Kind).ToLower(), Clips);
	}

	/**
	 * Every kind of Lane that fires an effect, in the order of `EEffect`.
	 */
	constexpr const TCHAR* Kinds[] = {TEXT("Flames"), TEXT("Sparks"), TEXT("Jets"), TEXT("SmokeColumns"), TEXT("SmokeBed"), TEXT("Confetti")};

	/**
	 * The shots of the devices of an effect.
	 */
	TArray<FDeviceShot> ShotsOf(const EEffect Effect, const FEffectDevicesState& Devices)
	{
		TArray<FDeviceShot> Shots;

		/**
		 * Adds the shot of each of some devices.
		 */
		const auto Add = [&Shots](const auto& Of) {
			for (const auto& Device : Of)
			{
				Shots.Add(Device.Shot);
			}
		};

		switch (Effect)
		{
			case EEffect::Flames:
				Add(Devices.FlameUnits);
				break;

			case EEffect::Sparks:
				Add(Devices.SparkMachines);
				break;

			case EEffect::Jets:
				Add(Devices.Co2Jets);
				break;

			case EEffect::SmokeColumns:
				Add(MakeArrayView(Devices.SmokeMachines).Left(SmokeColumnCount));
				break;

			case EEffect::SmokeBed:
				Add(MakeArrayView(Devices.SmokeMachines).RightChop(SmokeColumnCount));
				break;

			case EEffect::Confetti:
				Shots.Add(Devices.Confetti.Shot);
				break;

			case EEffect::Count:
				break;
		}

		return Shots;
	}

	/**
	 * How many of some shots fired a time ago, seconds.
	 */
	int32 FiredSince(const TConstArrayView<FDeviceShot> Shots, const double Seconds)
	{
		int32 Count = 0;

		for (const FDeviceShot& Shot : Shots)
		{
			Count += Shot.bHasFired && FMath::IsNearlyEqual(Shot.SinceFiredSeconds, Seconds, SameSeconds) ? 1 : 0;
		}

		return Count;
	}

	/**
	 * A Score with a shot of every effect early on and another later, but for the confetti,
	 * which is thrown once, and the smoke, whose machines heat up for longer than it lasts.
	 */
	TSharedRef<const FLoadedScore> EveryEffect()
	{
		return ScoreExamples::LoadLanes({
			LaneOf(TEXT("\"Flames\""), TEXT("flames"), {ShotClip(TEXT("flames-1"), 2.0, 1.0), ShotClip(TEXT("flames-2"), 12.0, 2.0, TEXT(R"(,"FlameLevel":0.9)"))}),
			LaneOf(TEXT("\"Sparks\""), TEXT("sparks"), {ShotClip(TEXT("sparks-1"), 3.0, 2.0), ShotClip(TEXT("sparks-2"), 13.0, 4.0)}),
			LaneOf(TEXT("\"Jets\""), TEXT("jets"), {ShotClip(TEXT("jets-1"), 4.0, 2.0, TEXT(R"(,"JetMask":3)")), ShotClip(TEXT("jets-2"), 7.0, 1.5, TEXT(R"(,"JetMask":6)"))}),
			LaneOf(TEXT("\"SmokeColumns\""), TEXT("columns"), {ShotClip(TEXT("columns-1"), 1.0, 4.0)}),
			LaneOf(TEXT("\"SmokeBed\""), TEXT("bed"), {ShotClip(TEXT("bed-1"), 0.0, 8.0)}),
			LaneOf(TEXT("\"Confetti\""), TEXT("confetti"), {ShotClip(TEXT("confetti-1"), 6.0, 2.0, TEXT(R"(,"ConfettiPieces":120000)"))}),
		});
	}

	/**
	 * How long ago the youngest flame was lit that a frame shows, seconds; none where it shows none.
	 */
	TOptional<double> FlameIn(const FShowFrame& Shown)
	{
		const FFlameUnitState& Unit = Shown.Show.Effects.Devices.FlameUnits[0];

		return EffectDevices::FlameAt(Unit).LuminousFlux > 0.0 || (Unit.bIsArmed && EffectDevices::IsShowing(Unit.Shot, EffectDevices::FlameVisibleSeconds(Unit.Shot))) ? Unit.Shot.SinceFiredSeconds : TOptional<double>();
	}

	/**
	 * Plays a desk for a time and says when the strobes and the flames flash the room together, seconds: when their
	 * light has gone up by what the limit counts as a flash, after it went down by as much (`FFlashCount::Swing`).
	 */
	TArray<double> FlashesOver(FDesk& Desk, const double Seconds, const TFunctionRef<void(double)>& Before)
	{
		/**
		 * The light of both, as a share of the whole strobe field's, of which the flames at their full give a third.
		 */
		const auto LightIn = [](const FShowFrame& Shown) {
			return StrobeField::ShareOf(StrobeField::ShownOf(Shown.Strobes[0])) * StrobeCount + EffectDevices::FlameLightAt(Shown.Show.Effects.Devices.FlameUnits[0]) / 3.0;
		};

		TArray<double> Flashes;
		double Turn = LightIn(Desk.Frame());
		bool bIsUp = false;

		for (int32 Step = 1; Step * FDesk::MechanicsStepSeconds < Seconds; ++Step)
		{
			const double Now = Step * FDesk::MechanicsStepSeconds;
			Before(Now);
			Desk.Advance(FDesk::MechanicsStepSeconds);
			const double Light = LightIn(Desk.Frame());

			// The brightest since it came up, or the darkest since it went down.
			Turn = bIsUp ? FMath::Max(Turn, Light) : FMath::Min(Turn, Light);

			if (FMath::Abs(Light - Turn) < FFlashCount::Swing)
			{
				continue;
			}

			bIsUp = !bIsUp;
			Turn = Light;

			if (bIsUp)
			{
				Flashes.Add(Now);
			}
		}

		return Flashes;
	}
}

/**
 * What the Clips of a loaded Score fire: flames, sparks, CO2 jets, smoke and confetti.
 */
BEGIN_DEFINE_SPEC(FEffectClipsSpec, "Perihelion.EffectClips", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * Tests that no more flashes are shown than the limit on flicker lets pass, and that some are.
 */
void TestFlashes(const TCHAR* const What, const TArray<double>& Flashes)
{
	const int32 InOne = MostWithin(Flashes, 1.0);
	const int32 InFive = MostWithin(Flashes, 5.0);
	TestTrue(FString::Printf(TEXT("%s: %d flashes, %d in a second and %d in five at most"), What, Flashes.Num(), InOne, InFive), Flashes.Num() > 5 && InOne <= 3 && InFive <= FlashLimits::MostInFiveSeconds);
}

END_DEFINE_SPEC(FEffectClipsSpec)

void FEffectClipsSpec::Define()
{
	It(TEXT("fire on their first beat and for as long as they lie there, at either tempo of the music"), [this]() {
		for (int32 Effect = 0; Effect < static_cast<int32>(EEffect::Count); ++Effect)
		{
			for (const double Start : {9.0, 41.0})
			{
				const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes({LaneOf(FString::Printf(TEXT("\"%s\""), Kinds[Effect]), TEXT("effect"), {ShotClip(TEXT("shot"), Start, 1.0)})}, {}, TEXT("tempo-change"));
				const double Fires = Score->Music().SecondsAt(Start);
				const double Lasts = Score->Music().SecondsAt(Start + 1.0) - Fires;
				const FString What = FString::Printf(TEXT("%s on beat %g"), Kinds[Effect], Start);

				/**
				 * The shots as the Score has them at a second.
				 */
				const auto At = [&Score, Effect](const double Seconds) {
					return ShotsOf(static_cast<EEffect>(Effect), Score->StateAt(Seconds).Effects.Devices);
				};

				for (const FDeviceShot& Shot : At(Fires - 0.001))
				{
					TestFalse(What + TEXT(" had fired before"), Shot.bHasFired);
				}

				TestTrue(What + TEXT(" fires"), FiredSince(At(Fires), 0.0) > 0);
				TestEqual(What + TEXT(" fires every device of it at once"), FiredSince(At(Fires + 0.25), 0.25), FiredSince(At(Fires), 0.0));

				for (const FDeviceShot& Shot : At(Fires))
				{
					if (Shot.bHasFired && Effect != static_cast<int32>(EEffect::Confetti))
					{
						TestEqual(What + TEXT(" runs, s"), Shot.DurationSeconds, Lasts, SameSeconds);
					}
				}
			}
		}
	});

	It(TEXT("fire the devices that the built-in show does, no higher and with no more in them"), [this]() {
		const TSharedRef<const FLoadedScore> Score = EveryEffect();
		TSet<int32> Shots;

		// The built-in show, a quarter of a second at a time.
		for (int32 Quarter = 0; Quarter * 0.25 < 110.0; ++Quarter)
		{
			const FEffectDevicesState Devices = Score::StateAt(Quarter * 0.25).Effects.Devices;
			const TStaticArray<const FDeviceShot*, EffectDevices::ShotCount> Fired = EffectDevices::ShotsOf(Devices);

			for (int32 Shot = 0; Shot < Fired.Num(); ++Shot)
			{
				Shots.Append(Fired[Shot]->bHasFired ? TSet<int32>{Shot} : TSet<int32>());
			}
		}

		const FEffectDevicesState Devices = FrameAtBeat(*Score, 20.0).Show.Effects.Devices;
		const TStaticArray<const FDeviceShot*, EffectDevices::ShotCount> Fired = EffectDevices::ShotsOf(Devices);

		for (int32 Shot = 0; Shot < Fired.Num(); ++Shot)
		{
			TestTrue(FString::Printf(TEXT("The built-in show fires device %d too"), Shot), !Fired[Shot]->bHasFired || Shots.Contains(Shot));
		}

		for (const FFlameUnitState& Unit : Devices.FlameUnits)
		{
			TestFalse(TEXT("The big-flame valve"), Unit.bIsBigFlame);
		}

		for (const FSparkMachineState& Machine : Devices.SparkMachines)
		{
			TestEqual(TEXT("A fountain's height, m"), Machine.HeightMetres, Score::StateAt(8.0).Effects.Devices.SparkMachines[0].HeightMetres);
		}
	});

	It(TEXT("blast the jets they name, and leave the others as they were"), [this]() {
		const TSharedRef<const FLoadedScore> Score = EveryEffect();
		const FEffectsState Effects = FrameAtBeat(*Score, 8.0).Show.Effects;
		const TStaticArray<FCo2JetState, JetCount>& Jets = Effects.Devices.Co2Jets;
		// Two beats are a second.
		TestEqual(TEXT("The first, in the first blast alone, s"), Jets[0].Shot.SinceFiredSeconds, 2.0, SameSeconds);
		TestEqual(TEXT("Its blast, s"), Jets[0].Shot.DurationSeconds, 1.0, SameSeconds);
		TestEqual(TEXT("The second, in both, s"), Jets[1].Shot.SinceFiredSeconds, 0.5, SameSeconds);
		TestEqual(TEXT("The third, in the second blast alone, s"), Jets[2].Shot.SinceFiredSeconds, 0.5, SameSeconds);
		TestEqual(TEXT("The blast of the second, s"), Jets[1].Shot.DurationSeconds, 0.75, SameSeconds);
		TestEqual(TEXT("Those that blast now"), static_cast<int32>(Effects.JetMask), 6);

		for (int32 Jet = 3; Jet < JetCount; ++Jet)
		{
			TestFalse(FString::Printf(TEXT("Jet %d has fired"), Jet), Jets[Jet].Shot.bHasFired);
		}
	});

	It(TEXT("keep the level of a flame while its valve stands open, and throw as much confetti as they say"), [this]() {
		const TSharedRef<const FLoadedScore> Score = EveryEffect();
		TestEqual(TEXT("As the valve opens"), FrameAtBeat(*Score, 12.0).Show.Effects.FlameLevel, 0.9);
		TestEqual(TEXT("Just before it closes"), FrameAtBeat(*Score, 13.9).Show.Effects.FlameLevel, 0.9);
		TestEqual(TEXT("Once it has"), FrameAtBeat(*Score, 14.1).Show.Effects.FlameLevel, 0.0);
		TestTrue(TEXT("Without one it rises and falls as the built-in show's does"), FrameAtBeat(*Score, 2.1).Show.Effects.FlameLevel < 1.0 && FrameAtBeat(*Score, 2.6).Show.Effects.FlameLevel == 1.0);
		TestEqual(TEXT("The pieces"), FrameAtBeat(*Score, 8.0).Show.Effects.Devices.Confetti.Pieces, 120000);
	});

	It(TEXT("burn with the light of their level and as much lower, and with that of a command over it"), [this]() {
		/**
		 * A flame half a second after its Clip fired it with a level, under what the Programmer holds.
		 */
		const auto BurnAt = [](const TCHAR* const Level, const TOptional<double>& Held) {
			FDesk Desk(ScoreExamples::LoadLanes({LaneOf(TEXT("\"Flames\""), TEXT("flames"), {ShotClip(TEXT("flames"), 4.0, 2.0, Level)})}));
			Desk.SetTransport({.Seconds = 2.0, .bIsPlaying = true});
			FPerihelionShowParameters Show;
			Show.Effects.FlameLevel = Held;
			Desk.SetShow(Show);

			for (int32 Frame = 0; Frame < 30; ++Frame)
			{
				Desk.Advance(1.0 / 60.0);
			}

			return EffectDevices::FlameAt(Desk.Frame().Show.Effects.Devices.FlameUnits[0]);
		};

		const EffectDevices::FFlameBurn Full = BurnAt(TEXT(""), {});
		const EffectDevices::FFlameBurn Low = BurnAt(TEXT(R"(,"FlameLevel":0.25)"), {});
		TestTrue(TEXT("It burns"), Full.LuminousFlux > 0.0);
		TestEqual(TEXT("A quarter of the light"), Low.LuminousFlux / Full.LuminousFlux, 0.25, 1e-6);
		TestTrue(FString::Printf(TEXT("It stands %.2f m high, and %.2f at its full"), Low.HeightMetres, Full.HeightMetres), Low.HeightMetres < 0.7 * Full.HeightMetres && Low.HeightMetres > 1.0);
		TestEqual(TEXT("Half the light by command"), BurnAt(TEXT(R"(,"FlameLevel":0.25)"), 0.5).LuminousFlux / Full.LuminousFlux, 0.5, 1e-6);
		TestEqual(TEXT("None"), BurnAt(TEXT(R"(,"FlameLevel":0)"), {}).LuminousFlux, 0.0);
	});

	It(TEXT("look the same whether they are played to or jumped to: fire, fog, smoke and the confetti on its way down"), [this]() {
		const TSharedRef<const FLoadedScore> Score = EveryEffect();
		FDesk Played(Score);
		Played.SetTransport({.Seconds = 0.0, .bIsPlaying = true});
		int32 InTheAir = 0;

		for (const double Until : {1.2, 2.3, 3.9, 6.2, 7.4, 10.0, 14.0})
		{
			while (Played.Seconds() < Until)
			{
				Played.Advance(1.0 / 60.0);
			}

			FDesk Jumped(Score);
			// A while after the desk's own start, which brings the room's light up.
			Jumped.Advance(0.5);
			Jumped.SetTransport({.Seconds = Played.Seconds(), .bIsPlaying = true});
			const FEffectsState Here = Played.Frame().Show.Effects;
			const FEffectsState There = Jumped.Frame().Show.Effects;
			const TStaticArray<const FDeviceShot*, EffectDevices::ShotCount> HereShots = EffectDevices::ShotsOf(Here.Devices);
			const TStaticArray<const FDeviceShot*, EffectDevices::ShotCount> ThereShots = EffectDevices::ShotsOf(There.Devices);

			/**
			 * Tests that two shots are one.
			 */
			const auto TestSame = [this, Until](const FString& What, const FDeviceShot& One, const FDeviceShot& Other) {
				TestEqual(FString::Printf(TEXT("At %g s, %s has fired"), Until, *What), One.bHasFired, Other.bHasFired);

				if (One.bHasFired && Other.bHasFired)
				{
					TestEqual(FString::Printf(TEXT("At %g s, %s since, s"), Until, *What), One.SinceFiredSeconds, Other.SinceFiredSeconds, SameSeconds);
					TestEqual(FString::Printf(TEXT("At %g s, %s lasts, s"), Until, *What), One.DurationSeconds, Other.DurationSeconds, SameSeconds);
				}
			};

			for (int32 Shot = 0; Shot < HereShots.Num(); ++Shot)
			{
				TestSame(FString::Printf(TEXT("device %d"), Shot), *HereShots[Shot], *ThereShots[Shot]);
				TestEqual(FString::Printf(TEXT("At %g s, the earlier run of device %d, s"), Until, Shot), Played.DeviceFirings().FiringsOf(Shot).EarlierOnSeconds, Jumped.DeviceFirings().FiringsOf(Shot).EarlierOnSeconds, SameSeconds);
			}

			for (int32 Machine = 0; Machine < SmokeMachineCount; ++Machine)
			{
				TestSame(FString::Printf(TEXT("smoke machine %d's burst before"), Machine), Here.Devices.SmokeMachines[Machine].Earlier, There.Devices.SmokeMachines[Machine].Earlier);
			}

			for (int32 Unit = 0; Unit < FlameUnitCount; ++Unit)
			{
				TestEqual(FString::Printf(TEXT("At %g s, flame %d is armed"), Until, Unit), Here.Devices.FlameUnits[Unit].bIsArmed, There.Devices.FlameUnits[Unit].bIsArmed);
			}

			TestSame(TEXT("the confetti"), Here.Devices.Confetti.Shot, There.Devices.Confetti.Shot);
			TestEqual(TEXT("The pieces"), Here.Devices.Confetti.Pieces, There.Devices.Confetti.Pieces);
			// The pieces take far longer than that to come down.
			InTheAir += EffectDevices::IsShowing(Here.Devices.Confetti.Shot, 10.0) ? 1 : 0;
		}

		TestTrue(TEXT("The confetti was on its way down at some of them"), InTheAir > 1);
	});

	It(TEXT("are all remembered over 15 minutes, at once after a jump"), [this]() {
		const auto [Music, Json] = ScoreExamples::Longest();
		// The longest Score's last beat, and two beats of it at its slower tempo are a second.
		constexpr double Beats = 2040.0;
		ScoreExamples::Set(
			Json, TEXT("Lanes"), FString::Printf(TEXT("[%s]"), *FString::Join(TArray<FString>{LaneEvery(TEXT("Flames"), 8.0, 1.0, Beats), LaneEvery(TEXT("Jets"), 4.0, 1.0, Beats), LaneEvery(TEXT("SmokeColumns"), 160.0, 2.0, Beats)}, TEXT(","))));
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::Load(Music, Json);
		FDesk Desk(Score);
		const double Start = FPlatformTime::Seconds();
		Desk.SetTransport({.Seconds = Score->Music().SecondsAt(Beats - 1.0), .bIsPlaying = true});
		AddInfo(FString::Printf(TEXT("The jump to the end took %.0f ms"), (FPlatformTime::Seconds() - Start) * 1000.0));

		/**
		 * How long a device had been on before its latest shot, seconds.
		 */
		const auto Earlier = [&Desk](const int32 Shot) {
			return Desk.DeviceFirings().FiringsOf(Shot).EarlierOnSeconds;
		};

		// The first 840 beats at 120 a minute and the other 1,200 at 150, each shot but the last counted.
		TestEqual(TEXT("A jet's 509 shots, s"), Earlier(0), 210 * 0.5 + 299 * 0.4, 0.001);
		TestEqual(TEXT("A flame unit's 254 shots, s"), Earlier(JetCount), 105 * 0.5 + 149 * 0.4, 0.001);
		double Columns = 0.0;

		for (int32 Machine = 0; Machine < SmokeMachineCount; ++Machine)
		{
			Columns = FMath::Max(Columns, Earlier(EffectDevices::FirstSmokeShot + Machine));
		}

		TestEqual(TEXT("A column machine's 12 bursts, s"), Columns, 6 * 1.0 + 6 * 0.8, 0.001);
	});

	It(TEXT("leave no smoke in the air that the next burst would take out of it"), [this]() {
		// The stage draws a machine's last two bursts, so the one before those has to be gone.
		for (const EEffect Effect : {EEffect::SmokeColumns, EEffect::SmokeBed})
		{
			const FDeviceShot Shot{.bHasFired = true, .DurationSeconds = EffectDevices::LongestShotSeconds(Effect).Get(0.0)};
			TestTrue(TEXT("A burst is gone before the next"), SmokePlume::VisibleSeconds(Shot) < Shot.DurationSeconds + EffectDevices::RecoverySecondsOf(Effect));
		}
	});

	It(TEXT("leave a jet's fog as old as it is where the jets are held shut"), [this]() {
		const TSharedRef<const FLoadedScore> Score = EveryEffect();
		FDesk Desk(Score);
		// The first jet blasted at 2 s, the second and the third at 3.5 s.
		Desk.SetTransport({.Seconds = 4.0, .bIsPlaying = true});
		FPerihelionShowParameters Show;
		Show.Effects.Jets.bIsRunning = false;
		Desk.SetShow(Show);
		const TStaticArray<FCo2JetState, JetCount> Jets = Desk.Frame().Show.Effects.Devices.Co2Jets;
		TestEqual(TEXT("The first, s"), Jets[0].Shot.SinceFiredSeconds, 2.0, SameSeconds);
		TestEqual(TEXT("The second, s"), Jets[1].Shot.SinceFiredSeconds, 0.5, SameSeconds);
		TestFalse(TEXT("The second is armed"), Jets[1].bIsArmed);
		TestFalse(TEXT("The fourth has fired"), Jets[3].Shot.bHasFired);
	});

	It(TEXT("give way to an effect that is held, and go on where it is let go"), [this]() {
		const TSharedRef<const FLoadedScore> Score = EveryEffect();
		FDesk Desk(Score);
		Desk.SetTransport({.Seconds = 4.5, .bIsPlaying = true});
		FPerihelionShowParameters Show;
		Show.Effects.Sparks.StartSeconds = 4.6;
		Show.Effects.Confetti.StartSeconds = 4.6;
		Desk.SetShow(Show);

		for (int32 Frame = 0; Frame < 30; ++Frame)
		{
			Desk.Advance(1.0 / 60.0);
		}

		const FEffectDevicesState Held = Desk.Frame().Show.Effects.Devices;
		const FEffectDevicesState BuiltIn = Score::StateAt(8.0).Effects.Devices;
		TestEqual(TEXT("The sparks that are held, s"), Held.SparkMachines[0].Shot.SinceFiredSeconds, Desk.Seconds() - 4.6, SameSeconds);
		TestEqual(TEXT("They run as long as the built-in show's, s"), Held.SparkMachines[0].Shot.DurationSeconds, BuiltIn.SparkMachines[0].Shot.DurationSeconds, SameSeconds);
		TestEqual(TEXT("The confetti that is held, s"), Held.Confetti.Shot.SinceFiredSeconds, Desk.Seconds() - 4.6, SameSeconds);
		TestEqual(TEXT("The jets beside them are the Clip's, s"), Held.Co2Jets[0].Shot.SinceFiredSeconds, Desk.Seconds() - 2.0, SameSeconds);

		TestEqual(TEXT("As many pieces as the built-in show throws"), Held.Confetti.Pieces, Score::StateAt(0.0).Effects.ConfettiPieces);

		Desk.Release({.Channels = {EPerihelionChannel::Show}});
		const FEffectDevicesState Released = Desk.Frame().Show.Effects.Devices;
		TestEqual(TEXT("The sparks of the Clip again, s"), Released.SparkMachines[0].Shot.SinceFiredSeconds, Desk.Seconds() - 1.5, SameSeconds);
		TestEqual(TEXT("The confetti of the Clip again, s"), Released.Confetti.Shot.SinceFiredSeconds, Desk.Seconds() - 3.0, SameSeconds);
	});

	It(TEXT("flash the room no faster than the limit on flicker lets any light, the flames by themselves and beside the strobes"), [this]() {
		// At two beats a second the flames burst four times in one.
		const FString Bursting = LaneEvery(TEXT("Flames"), 0.5, 0.25, 31.0);
		const FString Strobing = LaneOf(TEXT("\"Strobes\""), TEXT("strobes"), {ScoreExamples::ClipOf(TEXT("strobing"), 0.0, 31.0, 0.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1},"Mode":{"Mode":"Flash"},"Rate":{"Rate":3}}}])"))});

		for (const bool bDoStrobesFlash : {false, true})
		{
			for (const bool bIsSoftened : {false, true})
			{
				const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes(bDoStrobesFlash ? TArray<FString>{Bursting, Strobing} : TArray<FString>{Bursting});
				FDesk Desk(Score);
				Desk.SetFlashes({.bAreSoftened = bIsSoftened});
				Desk.SetTransport({.Seconds = 0.0, .bIsPlaying = true});
				const TArray<double> Flashes = FlashesOver(Desk, 15.0, [](const double) {});
				TestFlashes(*FString::Printf(TEXT("%s%s"), bDoStrobesFlash ? TEXT("With the strobes") : TEXT("By themselves"), bIsSoftened ? TEXT(", softened") : TEXT("")), Flashes);
				TestTrue(TEXT("The Stage says that it held some back"), Desk.State().FlashesHeldBack > 0);
			}
		}
	});

	It(TEXT("hide no flash of the strobes that comes as they go out"), [this]() {
		TArray<FString> Strobing;

		// Each Clip flashes once as it starts, so they ask for four flashes a second.
		for (int32 Clip = 0; Clip < 12; ++Clip)
		{
			Strobing.Add(ScoreExamples::ClipOf(*FString::Printf(TEXT("strobing-%d"), Clip), 3.98 + 0.5 * Clip, 0.5, 0.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1},"Mode":{"Mode":"Flash"},"Rate":{"Rate":0}}}])")));
		}

		// The flames die for 0.45 s from 2.54 s on, or a little before
		// or after, and a flash begins as the last of them goes.
		for (const double Length : {1.0, 1.04, 1.08, 1.12, 1.16})
		{
			const FString Flames = LaneOf(TEXT("\"Flames\""), TEXT("flames"), {ShotClip(TEXT("flames"), 4.0, Length)});
			const FString Strobes = LaneOf(TEXT("\"Strobes\""), TEXT("strobes"), Strobing);
			FDesk Desk(ScoreExamples::LoadLanes({Flames, Strobes}));
			Desk.SetTransport({.Seconds = 1.5, .bIsPlaying = true});
			const TArray<double> Flashes = FlashesOver(Desk, 3.5, [](const double) {});
			double Nearest = 1.0;

			for (int32 Flash = 1; Flash < Flashes.Num(); ++Flash)
			{
				Nearest = FMath::Min(Nearest, Flashes[Flash] - Flashes[Flash - 1]);
			}

			// A frame shows a flash up to a step after it began.
			TestTrue(FString::Printf(TEXT("After %g beats of flames, %d flashes, %.3f s apart at least"), Length, Flashes.Num(), Nearest), Flashes.Num() > 4 && Nearest > FlashLimits::LeastSeconds - FDesk::MechanicsStepSeconds);
		}
	});

	It(TEXT("begin no burst beside the limit as a flash of the strobes goes out"), [this]() {
		const FString Strobes = LaneOf(TEXT("\"Strobes\""), TEXT("strobes"), {ScoreExamples::ClipOf(TEXT("strobing"), 4.0, 6.0, 0.0, 0.0, TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1},"Mode":{"Mode":"Flash"},"Rate":{"Rate":1}}}])"))});

		// A step of the desk after the other, so one burst begins in the very step in which the flash is over.
		for (int32 Later = 1; Later <= 6; ++Later)
		{
			const double Beat = 4.0 + 2.0 * Later * FDesk::MechanicsStepSeconds;
			FDesk Desk(ScoreExamples::LoadLanes({LaneOf(TEXT("\"Flames\""), TEXT("flames"), {ShotClip(TEXT("flames"), Beat, 1.0)}), Strobes}));
			Desk.SetTransport({.Seconds = 1.5, .bIsPlaying = true});
			const TArray<double> Flashes = FlashesOver(Desk, 1.2, [](const double) {});
			TestEqual(FString::Printf(TEXT("Flashes with a burst %d steps after the strobes'"), Later), Flashes.Num(), 1);
			TestEqual(FString::Printf(TEXT("Held back with a burst %d steps after the strobes'"), Later), Desk.State().FlashesHeldBack, 1);
		}
	});

	It(TEXT("rise under a hit of the strobes that dies away as the built-in show's do, and not after one that is cut off"), [this]() {
		for (const double Tail : {0.0, 0.2})
		{
			const FString Hit = FString::Printf(TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1},"Mode":{"Mode":"Flash"},"Rate":{"Rate":0},"FlashSeconds":{"FlashSeconds":0.05},"TailSeconds":{"TailSeconds":%g}}}])"), Tail);
			const FString Strobes = LaneOf(TEXT("\"Strobes\""), TEXT("strobes"), {ScoreExamples::ClipOf(TEXT("hit"), 4.0, 2.0, 0.0, 0.0, Hit)});
			FDesk Desk(ScoreExamples::LoadLanes({LaneOf(TEXT("\"Flames\""), TEXT("flames"), {ShotClip(TEXT("flames"), 4.0, 1.0)}), Strobes}));
			Desk.SetTransport({.Seconds = 1.5, .bIsPlaying = true});
			double Most = 0.0;
			double AtFirst = 0.0;

			while (Desk.Seconds() < 2.4)
			{
				Desk.Advance(1.0 / 240.0);
				const FShowFrame Shown = Desk.Frame();
				const double Flame = EffectDevices::FlameAt(Shown.Show.Effects.Devices.FlameUnits[0]).Level;
				AtFirst = StrobeField::ShareOf(StrobeField::ShownOf(Shown.Strobes[0])) > 0.0 ? Flame : AtFirst;
				Most = FMath::Max(Most, Flame);
			}

			// The flames' full is a third of the room's, of which a tenth is a flash.
			TestTrue(FString::Printf(TEXT("With a tail of %g s the flames reach %.2f of their full, %.2f as the strobes went out"), Tail, Most, AtFirst), Tail > 0.0 ? Most > 0.99 : Most - AtFirst < 0.31);
		}
	});

	It(TEXT("all play in the example Score, in which the limit on flicker leaves nothing out"), [this]() {
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadPair(TEXT("short"));
		FDesk Desk(Score);
		Desk.SetTransport({.Seconds = 0.0, .bIsPlaying = true});
		TStaticArray<int32, UE_ARRAY_COUNT(Kinds)> Fired(InPlace, 0);
		double Burning = 0.0;

		while (Desk.Seconds() < Score->LengthSeconds() - 0.1)
		{
			Desk.Advance(1.0 / 60.0);
			const FEffectDevicesState Devices = Desk.Frame().Show.Effects.Devices;
			Burning += FMath::IsNearlyEqual(EffectDevices::FlameLightAt(Devices.FlameUnits[0]), 0.9, 0.01) ? 1.0 / 60.0 : 0.0;

			for (int32 Effect = 0; Effect < Fired.Num(); ++Effect)
			{
				for (const FDeviceShot& Shot : ShotsOf(static_cast<EEffect>(Effect), Devices))
				{
					Fired[Effect] += Shot.bHasFired ? 1 : 0;
				}
			}
		}

		for (int32 Effect = 0; Effect < Fired.Num(); ++Effect)
		{
			TestTrue(FString::Printf(TEXT("%s fired"), Kinds[Effect]), Fired[Effect] > 0);
		}

		TestTrue(FString::Printf(TEXT("The flames burn at their level for %.2f s of the second their Clip lasts"), Burning), Burning > 0.75);
		TestEqual(TEXT("Flashes left out"), Desk.State().FlashesHeldBack, 0);
	});

	It(TEXT("burn on where a flash of the strobes is left out while they rise or stand, too faint to flash themselves"), [this]() {
		const FString Hit(TEXT(R"("Entries":[{"Parameters":{"Intensity":{"Intensity":1},"Mode":{"Mode":"Flash"},"Rate":{"Rate":0},"FlashSeconds":{"FlashSeconds":0.05}}}])"));

		// Around the step in which they reach their full, a fifth of a second after they fire.
		for (int32 Place = 0; Place <= 12; ++Place)
		{
			const double Second = 4.42 + 0.01 * Place;
			const FString Strobes = LaneOf(TEXT("\"Strobes\""), TEXT("strobes"), {ScoreExamples::ClipOf(TEXT("first"), 4.0, 0.3, 0.0, 0.0, Hit), ScoreExamples::ClipOf(TEXT("second"), Second, 0.3, 0.0, 0.0, Hit)});
			FDesk Desk(ScoreExamples::LoadLanes({LaneOf(TEXT("\"Flames\""), TEXT("flames"), {ShotClip(TEXT("flames"), 4.1, 1.0, TEXT(R"(,"FlameLevel":0.25)"))}), Strobes}));
			Desk.SetTransport({.Seconds = 1.5, .bIsPlaying = true});

			while (Desk.Seconds() < 2.45)
			{
				Desk.Advance(1.0 / 60.0);
			}

			TestEqual(FString::Printf(TEXT("Flashes left out with the second on beat %.2f"), Second), Desk.State().FlashesHeldBack, 1);
			TestTrue(FString::Printf(TEXT("The flames burn with the second on beat %.2f"), Second), EffectDevices::FlameAt(Desk.Frame().Show.Effects.Devices.FlameUnits[0]).Level > 0.99);
		}
	});

	It(TEXT("do not flicker where commands switch between two bursts as old as each other, one of which goes out sooner"), [this]() {
		// The Clip's burst stands for a second and the built-in show's
		// for 0.55, so for a while one is out and the other full.
		FDesk Desk(ScoreExamples::LoadLanes({LaneOf(TEXT("\"Flames\""), TEXT("flames"), {ShotClip(TEXT("flames"), 4.0, 2.0)})}));
		Desk.SetTransport({.Seconds = 1.9, .bIsPlaying = true});
		FPerihelionShowParameters Show;
		Show.Effects.Flames.StartSeconds = 2.0;
		int32 Rises = 0;
		double Turn = 0.0;
		bool bIsUp = false;

		for (int32 Step = 0; Step < 60; ++Step)
		{
			if (Desk.Seconds() > 2.6 && Step % 2 == 0)
			{
				if (Step % 4 == 0)
				{
					Desk.SetShow(Show);
				}
				else
				{
					Desk.Release({.Channels = {EPerihelionChannel::Show}});
				}
			}

			Desk.Advance(FDesk::MechanicsStepSeconds);
			const FFlameUnitState Unit = Desk.Frame().Show.Effects.Devices.FlameUnits[0];
			const double Light = EffectDevices::FlameAt(Unit).Level;
			Turn = bIsUp ? FMath::Max(Turn, Light) : FMath::Min(Turn, Light);

			// The flames' full is a third of the room's, of which a tenth is a flash.
			if (FMath::Abs(Light - Turn) > 0.31)
			{
				bIsUp = !bIsUp;
				Turn = Light;
				Rises += bIsUp ? 1 : 0;
			}
		}

		TestTrue(FString::Printf(TEXT("%d flashes in a second and a third"), Rises), Rises >= 1 && Rises <= 2);
	});

	It(TEXT("leave a burst out whole that comes too soon, and play one that has the time"), [this]() {
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes({LaneOf(TEXT("\"Flames\""), TEXT("flames"), {ShotClip(TEXT("first"), 2.0, 0.25), ShotClip(TEXT("soon"), 2.5, 1.0), ShotClip(TEXT("later"), 8.0, 1.0)})});
		FDesk Desk(Score);
		Desk.SetTransport({.Seconds = 0.5, .bIsPlaying = true});
		int32 First = 0;
		int32 Soon = 0;
		int32 Later = 0;

		while (Desk.Seconds() < 5.5)
		{
			Desk.Advance(1.0 / 60.0);
			const bool bBurns = FlameIn(Desk.Frame()).IsSet();
			First += bBurns && Desk.Seconds() < 1.25 ? 1 : 0;
			Soon += bBurns && Desk.Seconds() > 1.26 && Desk.Seconds() < 3.99 ? 1 : 0;
			Later += bBurns && Desk.Seconds() > 4.0 ? 1 : 0;
		}

		TestTrue(FString::Printf(TEXT("%d frames of the first burst"), First), First > 10);
		TestEqual(TEXT("Frames of the one a quarter of a second after it"), Soon, 0);
		TestTrue(FString::Printf(TEXT("%d frames of the one three seconds on"), Later), Later > 50);
		TestEqual(TEXT("Flashes held back"), Desk.State().FlashesHeldBack, 1);
	});

	It(TEXT("are held to the same limit where commands fire the flames in a show that stands, which the answer foretells"), [this]() {
		FDesk Desk(ScoreExamples::LoadLanes({}));
		Desk.SetTransport({.Seconds = 2.0, .bIsPlaying = false});
		int32 Asked = 0;
		int32 Foretold = 0;
		const TArray<double> Flashes = FlashesOver(Desk, 12.0, [&Desk, &Asked, &Foretold](const double Now) {
			if (Now < Asked * 0.2)
			{
				return;
			}

			++Asked;
			FPerihelionShowParameters Show;
			Show.Effects.Flames.bIsRunning = true;
			// Each a little older than the last, so that it is a shot of its own.
			Show.Effects.Flames.Elapsed = 0.001 * (Asked % 2);
			Show.Effects.Flames.DurationSeconds = 4.0;
			Foretold += Desk.SetShow(Show) == EPerihelionFlashForecast::SomeHeldBack ? 1 : 0;
		});
		TestFlashes(TEXT("By command"), Flashes);
		TestTrue(FString::Printf(TEXT("%d of %d commands were told"), Foretold, Asked), Foretold > 10 && Foretold < Asked);
	});

	It(TEXT("play out what was fired before the show's end, and fire no more"), [this]() {
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes({LaneOf(TEXT("\"Sparks\""), TEXT("sparks"), {ShotClip(TEXT("last"), 29.0, 2.0)})});
		FDesk Desk(Score);
		Desk.PlayScore(Score, Score->LengthSeconds());
		Desk.SetTransport({.Seconds = 14.0, .bIsPlaying = true});
		double Ran = 0.0;

		while (Ran < 6.0)
		{
			Desk.Advance(1.0 / 60.0);
			Ran += 1.0 / 60.0;
			const FDeviceShot Shot = Desk.Frame().Show.Effects.Devices.SparkMachines[0].Shot;

			// Fired half a second in, they burn for one and are out a little later.
			if (Ran > 0.6 && !FMath::IsNearlyEqual(Shot.SinceFiredSeconds, Ran - 0.5, 0.03))
			{
				AddError(FString::Printf(TEXT("After %.2f s the sparks are %.2f s old"), Ran, Shot.SinceFiredSeconds));

				break;
			}
		}

		TestEqual(TEXT("The show is over"), Desk.State().Phase, EPerihelionPhase::Over);
	});

	It(TEXT("have the flames burn on past the show's end as time goes by, however uneven the frames are"), [this]() {
		const TSharedRef<const FLoadedScore> Score = ScoreExamples::LoadLanes({LaneOf(TEXT("\"Flames\""), TEXT("flames"), {ShotClip(TEXT("last"), 29.5, 1.5)})});
		FDesk Desk(Score);
		Desk.PlayScore(Score, Score->LengthSeconds());
		Desk.SetTransport({.Seconds = Score->LengthSeconds() - 0.3, .bIsPlaying = true});

		/**
		 * How long ago the first flame was fired, as a desk's frame shows it, seconds.
		 */
		const auto FlameAge = [](const FDesk& Of) {
			return Of.Frame().Show.Effects.Devices.FlameUnits[0].Shot.SinceFiredSeconds;
		};

		const double First = FlameAge(Desk);
		double Ran = 0.0;
		double Off = 0.0;

		for (int32 Frame = 0; Frame < 60; ++Frame)
		{
			const double Seconds = Frame % 2 == 0 ? 0.015 : 0.008;
			Desk.Advance(Seconds);
			Ran += Seconds;
			Off = FMath::Max(Off, FMath::Abs(FlameAge(Desk) - First - Ran));
		}

		TestEqual(TEXT("The show is over"), Desk.State().Phase, EPerihelionPhase::Over);
		TestTrue(FString::Printf(TEXT("Their age is %.4f s off at most"), Off), Off < 1e-3);

		const double Fired = Score->Music().SecondsAt(29.5);

		// To several places between two steps of the desk.
		for (const double Past : {0.1, 0.107, 0.115})
		{
			FDesk Jumped(Score);
			Jumped.PlayScore(Score, Score->LengthSeconds());
			Jumped.SetTransport({.Seconds = Score->LengthSeconds() + Past, .bIsPlaying = false});
			TestEqual(FString::Printf(TEXT("Their age after a jump to %g s past the end"), Past), FlameAge(Jumped), Score->LengthSeconds() + Past - Fired, 1e-3);
		}
	});
}

#endif
