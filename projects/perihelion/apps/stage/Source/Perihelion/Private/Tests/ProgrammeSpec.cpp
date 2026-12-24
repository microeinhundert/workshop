#include "Misc/AutomationTest.h"

#include "Algo/AnyOf.h"
#include "HAL/IConsoleManager.h"

#include "FixtureOptics.h"
#include "FixturePersonality.h"
#include "PixelLines.h"
#include "PropsLayout.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "Score.h"
#include "Score/KeyLight.h"
#include "StrobeField.h"
#include "Views.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * The step the programme is played in, seconds: a lighting desk sends its levels and positions 44 times a second.
	 */
	constexpr double DeskStep = 1.0 / 44.0;

	/**
	 * The desk steps of the score's 90 s loop.
	 */
	constexpr int32 LoopSteps = 90 * 44;

	/**
	 * The beats the score strikes an accent on (`projects/perihelion/docs/rebuild-plan.md`, decision 15): the gap
	 * columns' hits of act 3, on the first beat of each phrase and of its answer.
	 */
	constexpr double AccentBeats[] = {96.0, 104.0, 112.0, 120.0};

	/**
	 * The beats an accent may still be ringing for, its attack and its decay.
	 */
	constexpr double AccentTail = 2.0;

	/**
	 * The share of a head's light a breakup lets through at most: the wheel's gobos cover half the gate or more.
	 */
	constexpr double BreakupPass = 0.5;

	/**
	 * The share of its full light under which a head counts as dark.
	 */
	constexpr double Dark = 1.0 / 255.0;

	/**
	 * One head's channels at one step, as far as these specs read them.
	 */
	struct FPlayedHead
	{
		/**
		 * The pan, degrees.
		 */
		double Pan = 0.0;

		/**
		 * The tilt, degrees.
		 */
		double Tilt = 0.0;

		/**
		 * The light that leaves the head, 0 to 1 of its full output: what its dimmer's curve makes of the dimmer,
		 * less what a gobo stops.
		 */
		double Light = 0.0;
	};

	/**
	 * The show's palette at one step.
	 */
	struct FPlayedPalette
	{
		/**
		 * The act's key colour, linear.
		 */
		FLinearColor Primary;

		/**
		 * The act's accent colour, linear.
		 */
		FLinearColor Secondary;
	};

	/**
	 * The whole loop as the score asks it of the rig, step by step, with the two steps after its end, which are its
	 * first two again.
	 */
	struct FPlayedLoop
	{
		/**
		 * The heads of each step, `FixtureCount` a step.
		 */
		TArray<FPlayedHead> Heads;

		/**
		 * The palette of each step.
		 */
		TArray<FPlayedPalette> Palettes;

		/**
		 * The rig's light at each step: the sum of its heads'.
		 */
		TArray<double> Rig;

		/**
		 * The strobe field's light at each step, a share of all its bars at full.
		 */
		TArray<double> Field;

		/**
		 * The pixel lines' light at each step, a share of all of them at full.
		 */
		TArray<double> Lines;

		/**
		 * The room's light at each step: the rig's, a share of its heads at full, the field's and the lines'.
		 */
		TArray<double> Room;

		/**
		 * One head at one step.
		 */
		const FPlayedHead& At(const int32 Step, const int32 Head) const
		{
			return Heads[Step * Perihelion::FixtureCount + Head];
		}
	};

	/**
	 * The beat at a step of the loop.
	 */
	double BeatAt(const int32 Step)
	{
		return Step * DeskStep * Perihelion::Score::Tempo / 60.0;
	}

	/**
	 * Whether an accent of the score strikes or rings between two beats.
	 */
	bool IsAccented(const double FromBeat, const double ToBeat)
	{
		return Algo::AnyOf(AccentBeats, [FromBeat, ToBeat](const double Accent) {
			return ToBeat >= Accent - 0.05 && FromBeat <= Accent + AccentTail;
		});
	}

	/**
	 * Plays the loop once for every spec that reads it.
	 */
	const FPlayedLoop& PlayedLoop()
	{
		static const FPlayedLoop Loop = [] {
			using namespace Perihelion;

			constexpr int32 Steps = LoopSteps + 2;
			FPlayedLoop Played;
			Played.Heads.Reserve(Steps * FixtureCount);
			Played.Palettes.Reserve(Steps);
			Played.Rig.Reserve(Steps);

			for (int32 Step = 0; Step < Steps; ++Step)
			{
				const FShowFrame Frame = Score::FrameAt(Step * DeskStep);
				double Rig = 0.0;

				for (const FFixtureState& Head : Frame.Fixtures)
				{
					const double Light = RigLights::Output(Head) * (Head.RotatingGobo != 0 ? BreakupPass : 1.0);
					Played.Heads.Add({.Pan = Head.Pan, .Tilt = Head.Tilt, .Light = Light});
					Rig += Light;
				}

				Played.Palettes.Add({.Primary = Frame.Show.Palette.Primary, .Secondary = Frame.Show.Palette.Secondary});
				Played.Rig.Add(Rig);
				double Field = 0.0;

				for (int32 Strobe = 0; Strobe < StrobeCount; ++Strobe)
				{
					Field += StrobeField::ShareOf(StrobeField::AskedOf(Frame.Strobes[Strobe])) * StrobeField::FlashIn(Frame.Strobes[Strobe], Strobe, DeskStep).Light;
				}

				Played.Field.Add(Field);
				double Lines = 0.0;

				for (int32 Line = 0; Line < PixelLineCount; ++Line)
				{
					Lines += PixelLines::ShareOf(Frame.PixelTubes, Line, Frame.Show);
				}

				Played.Lines.Add(Lines);
				Played.Room.Add(Rig / FixtureCount + Field + Lines);
			}

			return Played;
		}();

		return Loop;
	}

	/**
	 * The steps at which a level has swung by a share of its peak and turned: one per flash, a rise and the fall after
	 * it.
	 */
	TArray<int32> FlashesOf(const TConstArrayView<double> Levels, const double Swing)
	{
		TArray<int32> Flashes;
		double Extreme = Levels[0];
		bool bIsRising = true;

		for (int32 Step = 1; Step < Levels.Num(); ++Step)
		{
			const double Level = Levels[Step];

			if (bIsRising ? Level > Extreme : Level < Extreme)
			{
				Extreme = Level;
			}
			else if (FMath::Abs(Level - Extreme) > Swing)
			{
				if (bIsRising)
				{
					Flashes.Add(Step);
				}

				bIsRising = !bIsRising;
				Extreme = Level;
			}
		}

		return Flashes;
	}

	/**
	 * The most flashes that fall into any span of the given seconds.
	 */
	int32 MostWithin(const TConstArrayView<int32> Flashes, const double Seconds)
	{
		int32 Most = 0;
		int32 First = 0;

		for (int32 Last = 0; Last < Flashes.Num(); ++Last)
		{
			while ((Flashes[Last] - Flashes[First]) * DeskStep >= Seconds)
			{
				++First;
			}

			Most = FMath::Max(Most, Last - First + 1);
		}

		return Most;
	}

	/**
	 * The mean of the rig's light over an act.
	 */
	double MeanOfAct(const FPlayedLoop& Loop, const int32 Act)
	{
		constexpr int32 ActSteps = LoopSteps / Perihelion::ActCount;
		double Sum = 0.0;

		for (int32 Step = Act * ActSteps; Step < (Act + 1) * ActSteps; ++Step)
		{
			Sum += Loop.Rig[Step];
		}

		return Sum / ActSteps;
	}

	/**
	 * The largest value a sweep of the loop found, and where.
	 */
	struct FWorst
	{
		/**
		 * The largest value so far, in the unit of what is swept; 0 where none was above it.
		 */
		double Value = 0.0;

		/**
		 * The head it was found at; 0 where it is the whole show's.
		 */
		int32 Head = 0;

		/**
		 * The step it was found at.
		 */
		int32 Step = 0;

		/**
		 * Takes a value where it is larger.
		 */
		void Take(const double Candidate, const int32 InHead, const int32 InStep)
		{
			if (Candidate > Value)
			{
				Value = Candidate;
				Head = InHead;
				Step = InStep;
			}
		}

		/**
		 * Where it was found, in the plot's and the score's words.
		 */
		FString Where() const
		{
			const Perihelion::FRigFixture& Fixture = Perihelion::RigLayout::Fixtures()[Head];

			return FString::Printf(TEXT("%.3f at beat %.2f on head %d (group %d, cell %.1f)"), Value, BeatAt(Step), Head, static_cast<int32>(Fixture.Group), Fixture.Cell);
		}
	};

	/**
	 * The largest value a measure of one head at one step finds over the steps of the loop that count.
	 */
	FWorst LargestOver(const TFunctionRef<bool(int32 Step)>& Counts, const TFunctionRef<double(int32 Step, int32 Head)>& Measure)
	{
		FWorst Largest;

		for (int32 Step = 0; Step < LoopSteps; ++Step)
		{
			for (int32 Head = 0; Counts(Step) && Head < Perihelion::FixtureCount; ++Head)
			{
				Largest.Take(Measure(Step, Head), Head, Step);
			}
		}

		return Largest;
	}

	/**
	 * Every step of the loop, for a measure that counts all of them.
	 */
	bool EveryStep([[maybe_unused]] const int32 Step)
	{
		return true;
	}

	/**
	 * The spans a head stays lit for over the loop, seconds, added to a list.
	 */
	void AddLitSpans(const FPlayedLoop& Loop, const int32 Head, TArray<double>& Spans)
	{
		int32 LitSteps = 0;

		for (int32 Step = 0; Step <= LoopSteps; ++Step)
		{
			if (Step < LoopSteps && Loop.At(Step, Head).Light > Dark)
			{
				++LitSteps;
			}
			else if (LitSteps > 0)
			{
				Spans.Add(LitSteps * DeskStep);
				LitSteps = 0;
			}
		}
	}

	/**
	 * The share of the rig's heads that are lit at a step, 0 to 1.
	 */
	double LitShareAt(const FPlayedLoop& Loop, const int32 Step)
	{
		int32 Lit = 0;

		for (int32 Head = 0; Head < Perihelion::FixtureCount; ++Head)
		{
			Lit += Loop.At(Step, Head).Light > Dark ? 1 : 0;
		}

		return static_cast<double>(Lit) / Perihelion::FixtureCount;
	}

	/**
	 * The most of the rig that is lit at once outside the accents, and when.
	 */
	FWorst MostLitOf(const FPlayedLoop& Loop)
	{
		FWorst Most;

		for (int32 Step = 0; Step < LoopSteps; ++Step)
		{
			Most.Take(IsAccented(BeatAt(Step), BeatAt(Step + 1)) ? 0.0 : LitShareAt(Loop, Step), 0, Step);
		}

		return Most;
	}

	/**
	 * The share of the rig that is lit at the median over the loop.
	 */
	double MedianLitOf(const FPlayedLoop& Loop)
	{
		TArray<double> Shares;

		for (int32 Step = 0; Step < LoopSteps; ++Step)
		{
			Shares.Add(LitShareAt(Loop, Step));
		}

		Shares.Sort();

		return Shares[Shares.Num() / 2];
	}

	/**
	 * How far the largest channel of either palette colour moves from a step to the next over the loop, and when.
	 */
	FWorst LargestColorStepOf(const FPlayedLoop& Loop)
	{
		/**
		 * How far apart two colours are in their furthest channel.
		 */
		const auto DifferenceOf = [](const FLinearColor& A, const FLinearColor& B) {
			return FMath::Max3(FMath::Abs(A.R - B.R), FMath::Abs(A.G - B.G), FMath::Abs(A.B - B.B));
		};
		FWorst Largest;

		for (int32 Step = 0; Step < LoopSteps; ++Step)
		{
			Largest.Take(DifferenceOf(Loop.Palettes[Step].Primary, Loop.Palettes[Step + 1].Primary), 0, Step);
			Largest.Take(DifferenceOf(Loop.Palettes[Step].Secondary, Loop.Palettes[Step + 1].Secondary), 0, Step);
		}

		return Largest;
	}

	/**
	 * How far the rig's light rises and falls back, or falls and comes back, within a span of steps: the smaller of its
	 * largest rise and its largest fall.
	 */
	double ThereAndBack(const TConstArrayView<double> Levels)
	{
		double Lowest = Levels[0];
		double Highest = Levels[0];
		double Rise = 0.0;
		double Fall = 0.0;

		for (const double Level : Levels)
		{
			Lowest = FMath::Min(Lowest, Level);
			Highest = FMath::Max(Highest, Level);
			Rise = FMath::Max(Rise, Level - Lowest);
			Fall = FMath::Max(Fall, Highest - Level);
		}

		return FMath::Min(Rise, Fall);
	}

	/**
	 * How fast one of a head's angles moves from a step to the next, degrees a second: as the head is asked for it, so
	 * a turn all the way round to the same aim counts whole.
	 */
	double SpeedOf(const FPlayedLoop& Loop, double FPlayedHead::* const Angle, const int32 Step, const int32 Head)
	{
		return (Loop.At(Step + 1, Head).*Angle - Loop.At(Step, Head).*Angle) / DeskStep;
	}

	/**
	 * One aiming cue: its phrase and the rows it takes.
	 */
	struct FAimingCue
	{
		/**
		 * The phrase it answers, 0 to 11 over the loop.
		 */
		int32 Phrase = 0;

		/**
		 * The two or three rows.
		 */
		TArray<Perihelion::EFixtureGroup> Rows;
	};

	/**
	 * The score's aiming cues (`projects/perihelion/docs/rebuild-plan.md`, decision 15).
	 */
	TArray<FAimingCue> AimingCues()
	{
		using enum Perihelion::EFixtureGroup;

		const TArray<Perihelion::EFixtureGroup> Open = {Apron, BackRow};
		const TArray<Perihelion::EFixtureGroup> Cross = {RearTruss, Ladders};
		const TArray<Perihelion::EFixtureGroup> Blade = {Apron, RearTruss};
		const TArray<Perihelion::EFixtureGroup> Iris = {Rails, Ladders, BackRow};

		return {{0, Open}, {1, Cross}, {4, Blade}, {5, Iris}, {6, Cross}, {7, Open}, {10, Blade}, {11, Iris}};
	}

	/**
	 * How much light the heads throw into the Floor view's camera at a moment, lux: each one's intensity over the
	 * square of its distance, where the camera stands inside its beam or within a degree and a half of its edge.
	 */
	double GlareOnTheFloor(const double Seconds)
	{
		using namespace Perihelion;

		const FShowFrame Frame = Score::FrameAt(Seconds);
		const FVector Camera = Views::At(EPerihelionView::Floor, Frame.Show.Clock.Act, Seconds, 1.0, 0.0, 0.0).Position;
		double Lux = 0.0;

		for (int32 Head = 0; Head < FixtureCount; ++Head)
		{
			const FRigFixture& Fixture = RigLayout::Fixtures()[Head];
			const FFixtureState& State = Frame.Fixtures[Head];
			const RigLights::FHeadLight Light = RigLights::LightFor(State, FixtureOptics::ImageFor(State, Personalities::Profile), State.FocusDistance);
			const RigLights::FHeadPose Pose = RigLights::PoseFor(Fixture, State, RigLights::CarrierState(Frame, Fixture));
			const FVector ToCamera = Camera - Pose.Pivot;
			const double OffAxis = FMath::RadiansToDegrees(FMath::Acos(FMath::Clamp(ToCamera.GetSafeNormal() | Pose.Beam, -1.0, 1.0)));
			Lux += Light.bIsLit && OffAxis < Light.OuterConeDegrees + 1.5 ? Light.Candelas / ToCamera.SizeSquared() : 0.0;
		}

		return Lux;
	}

	/**
	 * How much light the flown banks throw at a moment on a face in the crowd that is turned to the stage and a little
	 * up, lux: each head's intensity over the square of its distance, by the slant it falls at, where the face stands
	 * inside its beam. The place is metres in the stage plan, at the height of a face over the floor.
	 */
	double LightOnAFace(const Perihelion::FShowFrame& Frame, const double Across, const double Along)
	{
		using namespace Perihelion;

		const FVector Face(Across, 1.65, Along);
		const FVector Turned = FVector(0.0, 0.35, -1.0).GetSafeNormal();
		double Lux = 0.0;

		for (int32 Head = 0; Head < FixtureCount; ++Head)
		{
			const FRigFixture& Fixture = RigLayout::Fixtures()[Head];

			if (!RigLayout::FlownBank(Fixture.Group).IsSet())
			{
				continue;
			}

			const FFixtureState& State = Frame.Fixtures[Head];
			const RigLights::FHeadLight Light = RigLights::LightFor(State, FixtureOptics::ImageFor(State, Personalities::Profile), State.FocusDistance);
			const RigLights::FHeadPose Pose = RigLights::PoseFor(Fixture, State, RigLights::CarrierState(Frame, Fixture));
			const FVector ToFace = Face - Pose.Pivot;
			const double OffAxis = FMath::RadiansToDegrees(FMath::Acos(FMath::Clamp(ToFace.GetSafeNormal() | Pose.Beam, -1.0, 1.0)));
			Lux += Light.bIsLit && OffAxis < Light.OuterConeDegrees ? Light.Candelas / ToFace.SizeSquared() * FMath::Max(-(ToFace.GetSafeNormal() | Turned), 0.0) : 0.0;
		}

		return Lux;
	}

	/**
	 * The mean of that light over the first forty metres of the crowd at a beat of the score, lux.
	 */
	double LightOnTheAudience(const double Beat)
	{
		const Perihelion::FShowFrame Frame = Perihelion::Score::FrameAt(Beat * 60.0 / Perihelion::Score::Tempo);
		double Lux = 0.0;
		int32 Faces = 0;

		for (double Along = 14.0; Along <= 48.0; Along += 2.0)
		{
			for (double Across = -26.0; Across <= 26.0; Across += 2.0)
			{
				Lux += LightOnAFace(Frame, Across, Along);
				++Faces;
			}
		}

		return Lux / Faces;
	}

	/**
	 * Whether a head is one of the four behind the middle two CO2 jets (3.65 m out, the truss's heads 1.2 m
	 * apart), which light their plumes through act 5 and take no part in its cues.
	 */
	bool IsBehindAMiddleJet(const Perihelion::FRigFixture& Fixture)
	{
		return Fixture.Group == Perihelion::EFixtureGroup::RearTruss && FMath::Abs(FMath::Abs(Fixture.PlanPosition.X) - 3.65) < 1.2;
	}

	/**
	 * The brightest any head of a cue's rows stands between two beats of the cue.
	 */
	FWorst BrightestOf(const FAimingCue& Cue, const double FromBeat, const double ToBeat)
	{
		const FPlayedLoop& Loop = PlayedLoop();
		const double CueStart = Cue.Phrase * Perihelion::Score::BeatsPerPhrase + 8.0;

		return LargestOver([CueStart, FromBeat, ToBeat](const int32 Step) {
			return FMath::IsWithinInclusive(BeatAt(Step) - CueStart, FromBeat, ToBeat);
		}, [&Loop, &Cue](const int32 Step, const int32 Head) {
			const Perihelion::FRigFixture& Fixture = Perihelion::RigLayout::Fixtures()[Head];
			const bool bIsTheJets = Cue.Phrase >= 10 && IsBehindAMiddleJet(Fixture);

			return Cue.Rows.Contains(Fixture.Group) && !bIsTheJets ? Loop.At(Step, Head).Light : 0.0;
		});
	}

	/**
	 * The light of the dimmest and of the brightest of the gap columns' heads that strike, every second one up
	 * each column, at a beat of the score.
	 */
	TPair<double, double> ColumnLightAt(const double Beat)
	{
		const Perihelion::FShowFrame Frame = Perihelion::Score::FrameAt(Beat * 60.0 / Perihelion::Score::Tempo);
		TPair<double, double> Extremes(1.0, 0.0);

		// The columns' heads come last in the plot.
		for (int32 Head = Perihelion::ReferenceFixtureCount; Head < Perihelion::FixtureCount; ++Head)
		{
			if (FMath::RoundToInt32(Perihelion::RigLayout::Fixtures()[Head].Cell) % 2 != 0)
			{
				continue;
			}

			const double Light = Perihelion::RigLights::Output(Frame.Fixtures[Head]);
			Extremes.Key = FMath::Min(Extremes.Key, Light);
			Extremes.Value = FMath::Max(Extremes.Value, Light);
		}

		return Extremes;
	}

	/**
	 * How many heads light a CO2 jet's plume from behind at a moment: lit to a twelfth of full or more, upstage of
	 * it, their beams through the middle of its 6 to 7 m to within a stem's radius. The snow throws light forward,
	 * so it is a beam from upstage that a watcher sees it by.
	 */
	int32 HeadsLighting(const Perihelion::FShowFrame& Frame, const int32 Jet)
	{
		using namespace Perihelion;

		const FVector Middle = PropsLayout::Co2Nozzles()[Jet] + FVector(0.0, 3.5, 0.0);
		int32 Heads = 0;

		for (int32 Head = 0; Head < FixtureCount; ++Head)
		{
			const FRigFixture& Fixture = RigLayout::Fixtures()[Head];
			const RigLights::FHeadPose Pose = RigLights::PoseFor(Fixture, Frame.Fixtures[Head], RigLights::CarrierState(Frame, Fixture));
			const FVector ToMiddle = Middle - Pose.Pivot;
			const bool bIsThrough = (ToMiddle | Pose.Beam) > 0.0 && (ToMiddle - Pose.Beam * (ToMiddle | Pose.Beam)).Size() < 0.8;
			Heads += bIsThrough && ToMiddle.Z > 3.0 && RigLights::Output(Frame.Fixtures[Head]) >= 1.0 / 12.0 ? 1 : 0;
		}

		return Heads;
	}

	/**
	 * The score's light and movement over the whole loop, step by step of the desk, held to what a viewer can watch and
	 * a rig can do (`projects/perihelion/docs/rebuild-plan.md`, decision 15).
	 */
	BEGIN_DEFINE_SPEC(FProgrammeSpec, "Perihelion.Programme", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

	/**
	 * Tests that two heads light each plume of a blast that starts at a moment, seconds, soon after it and just
	 * before its valve closes, and none its cloud's place once that has gone. Every jet blasts, or every third: the
	 * one nearest the centre on each side.
	 */
	void TestBlast(const double Start, const int32 EveryJet)
	{
		for (int32 Jet = 0; Jet < Perihelion::JetCount; ++Jet)
		{
			/**
			 * Tests how many heads light the jet's plume at a moment, seconds.
			 */
			const auto TestHeads = [this, Jet](const double Seconds, const int32 Wanted) {
				TestEqual(FString::Printf(TEXT("Heads on jet %d at %.2f s"), Jet, Seconds), HeadsLighting(Perihelion::Score::FrameAt(Seconds), Jet), Wanted);
			};
			const int32 Wanted = Jet % EveryJet == 0 ? 2 : 0;
			TestHeads(Start + 0.35, Wanted);
			TestHeads(Start + 1.95, Wanted);
			TestHeads(Start + 6.5, 0);
		}
	}

	/**
	 * Tests that a moment, a beat of the score, gives a strobe of the field's middle column a share of its full light.
	 */
	void TestStrobeLight(const TCHAR* const What, const double Beat, const double Wanted)
	{
		const Perihelion::FShowFrame Frame = Perihelion::Score::FrameAt(Beat * 60.0 / Perihelion::Score::Tempo);
		TestEqual(What, FMath::Square(Frame.Strobes[Perihelion::StrobeColumnCount / 2].Intensity), Wanted, 1e-4);
	}

	/**
	 * Tests that the field's hits play at the share of its light that the variable gives, the accents after the drop at
	 * theirs of a hit, and the chases and the sparkle as they are cued.
	 */
	void TestHitLight(IConsoleVariable& HitLight)
	{
		const float Default = HitLight.GetFloat();
		TestEqual(TEXT("The variable's default"), Default, 1.0f);

		for (const float Share : {Default, 0.7f, 0.4f})
		{
			HitLight.Set(Share, ECVF_SetByCode);
			TestStrobeLight(TEXT("The drop's hit"), 96.05, Share);
			TestStrobeLight(TEXT("The first accent"), 104.05, 0.8 * Share);
			TestStrobeLight(TEXT("The last accent"), 120.05, 0.6 * Share);
			TestStrobeLight(TEXT("A chase"), 84.05, 0.1);
			TestStrobeLight(TEXT("The sparkle"), 92.05, 0.3);
		}

		HitLight.Set(Default, ECVF_SetByCode);
	}

	END_DEFINE_SPEC(FProgrammeSpec)

	void FProgrammeSpec::Define()
	{
		using namespace Perihelion;

		Describe(TEXT("the light"), [this]() {
			It(TEXT("keeps a head it lights on for four beats or more at the median"), [this]() {
				TArray<double> LitSeconds;

				for (int32 Head = 0; Head < FixtureCount; ++Head)
				{
					AddLitSpans(PlayedLoop(), Head, LitSeconds);
				}

				LitSeconds.Sort();
				TestTrue(TEXT("Heads that light"), LitSeconds.Num() >= FixtureCount / 2);

				const double Median = LitSeconds.IsEmpty() ? 0.0 : LitSeconds[LitSeconds.Num() / 2];
				TestTrue(FString::Printf(TEXT("A head stays lit %.2f s at the median"), Median), Median >= 4.0 * 60.0 / Score::Tempo);
			});

			It(TEXT("fades every head's level, by a tenth of full at most from one desk step to the next, outside the accents"), [this]() {
				const FPlayedLoop& Loop = PlayedLoop();
				const FWorst Largest = LargestOver([](const int32 Step) {
					return !IsAccented(BeatAt(Step), BeatAt(Step + 1));
				}, [&Loop](const int32 Step, const int32 Head) {
					return FMath::Abs(Loop.At(Step + 1, Head).Light - Loop.At(Step, Head).Light);
				});

				TestTrue(TEXT("The largest step of a head's level, ") + Largest.Where(), Largest.Value <= 0.1);
			});

			It(TEXT("holds the rig's light steady over every beat outside the accents: it never rises and falls back by a tenth of its peak"), [this]() {
				const TConstArrayView<double> Rig = PlayedLoop().Rig;
				const int32 BeatSteps = FMath::RoundToInt32(60.0 / Score::Tempo / DeskStep);
				const double Peak = FMath::Max(PlayedLoop().Rig);
				FWorst Largest;

				for (int32 Start = 0; Start + BeatSteps < LoopSteps; ++Start)
				{
					Largest.Take(IsAccented(BeatAt(Start), BeatAt(Start + BeatSteps)) ? 0.0 : ThereAndBack(Rig.Mid(Start, BeatSteps + 1)) / Peak, 0, Start);
				}

				TestTrue(FString::Printf(TEXT("The largest rise and fall within a beat, %.1f%% of the peak at beat %.2f"), 100.0 * Largest.Value, BeatAt(Largest.Step)), Largest.Value <= 0.1);
			});

			// ITU-R BT.1702-3 (November 2023) allows no more than three flashes in any second over a quarter of the
			// picture, and warns of flashing that goes on for more than five seconds even within that; the rig and the
			// strobe field fill the picture in most views, so each one's light and all of it together are held to both.
			It(TEXT("flashes three times at most in any second, and five at most in any five, the heads, the strobe field, the pixel lines and all of them together"), [this]() {
				const FPlayedLoop& Loop = PlayedLoop();
				const TPair<const TCHAR*, const TArray<double>*> Rooms[] = {{TEXT("the heads"), &Loop.Rig}, {TEXT("the field"), &Loop.Field}, {TEXT("the lines"), &Loop.Lines}, {TEXT("the room"), &Loop.Room}};

				for (const auto& [Name, Light] : Rooms)
				{
					// The heads' light is a sum of all of them, the others are shares of a system at full, and a
					// tenth of that is a flash, as the desk's own limit counts it.
					const double Swing = 0.1 * (Light == &Loop.Rig ? FMath::Max(*Light) : 1.0);
					const TArray<int32> Flashes = FlashesOf(*Light, Swing);
					const int32 InOneSecond = MostWithin(Flashes, 1.0);
					const int32 InFiveSeconds = MostWithin(Flashes, 5.0);

					TestTrue(FString::Printf(TEXT("%d flashes of %s in one second"), InOneSecond, Name), InOneSecond <= 3);
					TestTrue(FString::Printf(TEXT("%d flashes of %s in five seconds"), InFiveSeconds, Name), InFiveSeconds <= 5);
				}
			});

			It(TEXT("strikes the whole strobe field six times, on the drop's first three beats and three of the accents after it, and on no other"), [this]() {
				const FPlayedLoop& Loop = PlayedLoop();
				TArray<int32> Struck;

				for (int32 Step = 1; Step < LoopSteps; ++Step)
				{
					// The weakest hit gives over half of the field's full light, and a chase, which lights some of its
					// strobes to a third at most, stays far under that.
					if (Loop.Field[Step] >= 0.5 && Loop.Field[Step - 1] < 0.5)
					{
						Struck.Add(FMath::RoundToInt32(BeatAt(Step)));
					}
				}

				TestEqual(TEXT("The beats"), Struck, TArray<int32>({96, 97, 98, 104, 112, 120}));
			});

			It(TEXT("strikes the strobe field's hits at the share of its light a capture asks for, and at the score's own otherwise"), [this]() {
				if (IConsoleVariable* const HitLight = IConsoleManager::Get().FindConsoleVariable(TEXT("Perihelion.Strobes.HitLight")); TestNotNull(TEXT("The hits' variable"), HitLight))
				{
					TestHitLight(*HitLight);
				}
			});

			It(TEXT("keeps the strobe field dark in the opening, the breakdown, the drop's breath and the finale"), [this]() {
				const TPair<double, double> DarkBeats[] = {{0.0, 83.9}, {93.0, 95.9}, {99.0, 103.9}, {105.0, 111.9}, {128.0, 192.0}};

				for (int32 Step = 0; Step < LoopSteps; ++Step)
				{
					const double Beat = BeatAt(Step);
					const bool bIsDark = Algo::AnyOf(DarkBeats, [Beat](const TPair<double, double>& Span) {
						return Beat >= Span.Key && Beat <= Span.Value;
					});

					if (bIsDark && PlayedLoop().Field[Step] > 0.0)
					{
						AddError(FString::Printf(TEXT("The field gives %.3f of its light at beat %.2f"), PlayedLoop().Field[Step], Beat));
						return;
					}
				}
			});

			It(TEXT("keeps the pixel lines under a sixth of their light but for the drop's first beat, so the roof stays dark with lines in it"), [this]() {
				for (int32 Step = 0; Step < LoopSteps; ++Step)
				{
					const double Beat = BeatAt(Step);
					const double Light = PlayedLoop().Lines[Step];

					if (Light > 1.0 / 6.0 && (Beat < 95.9 || Beat > 97.0))
					{
						AddError(FString::Printf(TEXT("The lines give %.3f of their light at beat %.2f"), Light, Beat));
						return;
					}
				}
			});

			It(TEXT("draws the pixel lines on from the stage, off toward it in the drop's breath and off toward the back at the end, and never leaves them dark between"), [this]() {
				const TPair<double, double> LitBeats[] = {{8.0, 93.0}, {96.0, 103.4}, {112.6, 119.4}, {132.0, 188.0}};
				const double DarkBeats[] = {0.0, 95.6, 191.6};

				for (int32 Step = 0; Step < LoopSteps; ++Step)
				{
					const double Beat = BeatAt(Step);
					const bool bIsLit = Algo::AnyOf(LitBeats, [Beat](const TPair<double, double>& Span) {
						return Beat >= Span.Key && Beat <= Span.Value;
					});

					// The measure is luminance, of which the breakdown's deep blue, clear to see on a dark roof, holds
					// a sixth of white's.
					if (bIsLit && PlayedLoop().Lines[Step] < 0.002)
					{
						AddError(FString::Printf(TEXT("The lines give %.4f of their light at beat %.2f"), PlayedLoop().Lines[Step], Beat));
						return;
					}
				}

				for (const double Beat : DarkBeats)
				{
					TestTrue(FString::Printf(TEXT("Dark at beat %.1f"), Beat), PlayedLoop().Lines[FMath::Clamp(FMath::RoundToInt32(Beat / BeatAt(1)), 0, LoopSteps - 1)] < 0.0005);
				}
			});

			It(TEXT("draws every look on black: at least half the rig is out at every moment but an accent's, and two thirds at the median"), [this]() {
				const FWorst Most = MostLitOf(PlayedLoop());
				const double Median = MedianLitOf(PlayedLoop());
				TestTrue(FString::Printf(TEXT("%.0f%% of the heads lit at most, at beat %.2f"), 100.0 * Most.Value, BeatAt(Most.Step)), Most.Value <= 0.5);
				TestTrue(FString::Printf(TEXT("%.0f%% of the heads lit at the median"), 100.0 * Median), Median <= 1.0 / 3.0);
			});

			It(TEXT("breathes over the acts: the breakdown holds under half the light of the opening, and act 2 builds from it to the drop"), [this]() {
				const FPlayedLoop& Loop = PlayedLoop();
				const double Opening = MeanOfAct(Loop, 0);
				const double Breakdown = MeanOfAct(Loop, 1);
				const double Build = MeanOfAct(Loop, 2);
				const double Drop = MeanOfAct(Loop, 3);

				TestTrue(FString::Printf(TEXT("Breakdown %.1f against the opening's %.1f"), Breakdown, Opening), Breakdown < Opening / 2.0);
				TestTrue(FString::Printf(TEXT("Breakdown %.1f, build %.1f, drop %.1f"), Breakdown, Build, Drop), Breakdown < Build && Build < Drop);
			});

			It(TEXT("crosses from one act's colours to the next, and round the loop's end, by a twentieth at most from one desk step to the next"), [this]() {
				const FWorst Largest = LargestColorStepOf(PlayedLoop());
				TestTrue(FString::Printf(TEXT("The largest step of a colour, %.3f at beat %.2f"), Largest.Value, BeatAt(Largest.Step)), Largest.Value <= 0.05);
			});
		});

		Describe(TEXT("the hall"), [this]() {
			It(TEXT("sweeps its fans over the heads: never more than half of what one head at full would throw into the Floor view's camera"), [this]() {
				FWorst Most;

				for (int32 Step = 0; Step < LoopSteps; Step += 11)
				{
					Most.Take(GlareOnTheFloor(Step * DeskStep), 0, Step);
				}

				// A head at full throws its narrowest beam's 2,875,000 cd over the 34 to 40 m from the rig to there,
				// 1,800 lux at least, and a capture whites out at 1,700.
				TestTrue(FString::Printf(TEXT("%.0f lux at most, at beat %.2f"), Most.Value, BeatAt(Most.Step)), Most.Value <= 900.0);
			});

			It(TEXT("hangs a cloud over the audience in the breakdown: a flown bank swells to a twenty-fifth of full in each of its two phrases, and no further than a tenth"), [this]() {
				const TConstArrayView<FRigFixture> Fixtures = RigLayout::Fixtures();

				for (const int32 Phrase : {2, 3})
				{
					// The wash alone: later in a phrase the heads that take a gobo or a prism are lit further.
					constexpr double OpenBeats = 6.0;
					FWorst Open;
					FWorst Brightest;

					for (int32 Step = 0; Step < LoopSteps; ++Step)
					{
						if (FMath::FloorToInt32(BeatAt(Step) / Score::BeatsPerPhrase) != Phrase)
						{
							continue;
						}

						for (int32 Head = 0; Head < FixtureCount; ++Head)
						{
							if (RigLayout::FlownBank(Fixtures[Head].Group).IsSet())
							{
								const double Light = PlayedLoop().At(Step, Head).Light;
								Brightest.Take(Light, Head, Step);
								Open.Take(BeatAt(Step) < Phrase * Score::BeatsPerPhrase + OpenBeats ? Light : 0.0, Head, Step);
							}
						}
					}

					// At half of that a show's thin haze shows single beams and no cloud, from the Floor at beat 38.4.
					TestTrue(FString::Printf(TEXT("The wash at %.3f of full in phrase %d"), Open.Value, Phrase), Open.Value >= 0.04);
					TestTrue(FString::Printf(TEXT("%.3f of full at most in phrase %d"), Brightest.Value, Phrase), Brightest.Value <= 0.1);
				}
			});
		});

		Describe(TEXT("the accents"), [this]() {
			It(TEXT("strikes every second head of the gap columns to a third of full on four beats of act 3, an answer apart, and lets them ring out over two beats"), [this]() {
				for (const double Beat : AccentBeats)
				{
					const double Dimmest = ColumnLightAt(Beat + 0.01).Key;
					const double Brightest = ColumnLightAt(Beat + AccentTail).Value;

					// The act's red reaches a head at nine tenths of its light, which the dimmer carries.
					TestTrue(FString::Printf(TEXT("Every head at %.3f or more on beat %.0f"), Dimmest, Beat), Dimmest >= 0.9 / 3.0);
					TestTrue(FString::Printf(TEXT("Every head at %.3f or less two beats after beat %.0f"), Brightest, Beat), Brightest <= 0.1);
				}
			});
		});

		Describe(TEXT("the audience"), [this]() {
			It(TEXT("is lit from the front under the first cue of the opening and of the build, by 40 lux and more on its faces"), [this]() {
				for (const double Beat : {11.5, 13.5, 75.5, 77.5})
				{
					const double Lux = LightOnTheAudience(Beat);
					TestTrue(FString::Printf(TEXT("%.0f lx on the mean at beat %.1f"), Lux, Beat), Lux >= 40.0 && Lux <= 200.0);
				}
			});

			It(TEXT("is lit by heads that turned on it and turn back in the dark"), [this]() {
				const FPlayedLoop& Loop = PlayedLoop();

				for (const double PhraseBeat : {0.0, 64.0})
				{
					// The front bank turns from halfway through the fifth beat of the phrase to its ninth, and back
					// over the first five of the next.
					const FWorst Turning = LargestOver([PhraseBeat](const int32 Step) {
						const double Since = BeatAt(Step) - PhraseBeat;
						return (Since > 4.6 && Since < 9.0) || (Since > 16.1 && Since < 21.0);
					}, [&Loop](const int32 Step, const int32 Head) {
						const FRigFixture& Fixture = RigLayout::Fixtures()[Head];
						return Fixture.Group == EFixtureGroup::FlownFront && !Score::LightsThePerformer(Fixture) ? Loop.At(Step, Head).Light : 0.0;
					});

					TestTrue(TEXT("Turning, ") + Turning.Where(), Turning.Value <= 0.01);
				}
			});
		});

		Describe(TEXT("the jets"), [this]() {
			It(TEXT("light every plume that blasts with two heads from behind, from a third of a second into the blast to its end, and none between two blasts"), [this]() {
				// The jets' valves open for 2 s at each of these moments: all six in act 4, the middle two in act 5.
				TestBlast(60.0, 1);
				TestBlast(67.5, 1);
				TestBlast(75.0, 3);
				TestBlast(82.5, 3);
			});
		});

		Describe(TEXT("the movement"), [this]() {
			It(TEXT("asks no head to pan or tilt faster, or to start and stop harder, than its motors can"), [this]() {
				const FPlayedLoop& Loop = PlayedLoop();

				/**
				 * Tests one of the heads' two axes against its motor's limits over the whole loop.
				 */
				const auto TestAxis = [this, &Loop](const TCHAR* const Axis, double FPlayedHead::* const Angle, const Mechanics::FLimits& Limits) {
					const FWorst Fastest = LargestOver(&EveryStep, [&Loop, Angle](const int32 Step, const int32 Head) {
						return FMath::Abs(SpeedOf(Loop, Angle, Step, Head));
					});
					const FWorst Hardest = LargestOver(&EveryStep, [&Loop, Angle](const int32 Step, const int32 Head) {
						return FMath::Abs(SpeedOf(Loop, Angle, Step + 1, Head) - SpeedOf(Loop, Angle, Step, Head)) / DeskStep;
					});

					TestTrue(FString::Printf(TEXT("%s, degrees a second, %s"), Axis, *Fastest.Where()), Fastest.Value <= Limits.Speed);
					TestTrue(FString::Printf(TEXT("%s, degrees a second squared, %s"), Axis, *Hardest.Where()), Hardest.Value <= Limits.Acceleration);
				};

				TestAxis(TEXT("Pan"), &FPlayedHead::Pan, Personalities::Profile.Speeds.Pan);
				TestAxis(TEXT("Tilt"), &FPlayedHead::Tilt, Personalities::Profile.Speeds.Tilt);
			});

			It(TEXT("keeps every head's tilt inside its yoke's stop"), [this]() {
				const FPlayedLoop& Loop = PlayedLoop();
				const FWorst Furthest = LargestOver(&EveryStep, [&Loop](const int32 Step, const int32 Head) {
					return Loop.At(Step, Head).Tilt;
				});

				TestTrue(TEXT("The furthest tilt, ") + Furthest.Where(), Furthest.Value <= Personalities::Profile.FurthestTilt());
			});

			It(TEXT("moves the heads a cue takes onto their marks in black and opens them on the cue's beat"), [this]() {
				for (const FAimingCue& Cue : AimingCues())
				{
					const FWorst Marking = BrightestOf(Cue, -6.0, 0.0);
					const FWorst Open = BrightestOf(Cue, 0.0, 6.0);

					TestTrue(FString::Printf(TEXT("Phrase %d marks in black, %s"), Cue.Phrase, *Marking.Where()), Marking.Value <= Dark);
					TestTrue(FString::Printf(TEXT("Phrase %d opens, %s"), Cue.Phrase, *Open.Where()), Open.Value >= 0.03);
				}
			});
		});
	}
}

#endif
