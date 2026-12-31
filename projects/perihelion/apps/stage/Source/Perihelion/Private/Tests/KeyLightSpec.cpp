#include "Misc/AutomationTest.h"

#include "FixtureColor.h"
#include "FixtureOptics.h"
#include "FixturePersonality.h"
#include "PropsLayout.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "Score.h"
#include "Tests/ScoreExamples.h"
#include "VenueLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	/**
	 * The light on the performer's face that the design sheet asks of each act, lux
	 * (`projects/perihelion/docs/design-sheet/crowd-and-performer.md#decision-20`):
	 * none in the finale, which leaves him to his backlight.
	 */
	constexpr double FaceLux[Perihelion::Score::ActCount] = {300.0, 130.0, 300.0, 430.0, 0.0, 0.0};

	/**
	 * How far the light may stand from it, a share: a tenth, which neither a watcher nor a camera sees.
	 */
	constexpr double LuxTolerance = 0.1;

	/**
	 * The light under which a surface counts as unlit, lux: half of one on
	 * a white wall is 0.15 nits, nine stops under the wide cameras' white.
	 */
	constexpr double Unlit = 0.5;

	/**
	 * The steps a beat is looked at in, beats.
	 */
	constexpr double BeatStep = 0.5;

	/**
	 * The light one head throws on a place, as a meter held there reads it.
	 */
	struct FThrownLight
	{
		/**
		 * The illuminance, lux.
		 */
		double Lux = 0.0;

		/**
		 * The way the light travels, of unit length, in the stage plan.
		 */
		FVector Way = FVector::ForwardVector;
	};

	/**
	 * The frame of the show at a beat.
	 */
	Perihelion::FShowFrame FrameAtBeat(const double Beat)
	{
		return Perihelion::Score::FrameAt(Beat * 60.0 / Perihelion::Score::Tempo);
	}

	/**
	 * The light a head throws on a surface at a place, turned a way, both in the stage plan: its beam's intensity
	 * through its filters, over the square of the distance and by the slant it falls at, times what its iris, its
	 * blades and its gate leave of the image in that direction. What stands between them is left out.
	 */
	FThrownLight LightOf(const Perihelion::FShowFrame& Frame, const int32 Head, const FVector& Place, const FVector& Turned)
	{
		using namespace Perihelion;

		const FFixtureState& State = Frame.Fixtures[Head];
		const FixtureOptics::FHeadImage Image = FixtureOptics::ImageFor(State, Personalities::Profile);
		const RigLights::FHeadLight Light = RigLights::LightFor(State, Image, State.FocusDistance);

		if (!Light.bIsLit)
		{
			return FThrownLight();
		}

		const FRigFixture& Fixture = RigLayout::Fixtures()[Head];
		const RigLights::FHeadPose Pose = RigLights::PoseFor(Fixture, State, RigLayout::CarrierState(Frame, Fixture.Carrier));
		const FVector ToPlace = Place - Pose.Lens;
		const double Along = ToPlace | Pose.Beam;

		if (Along <= 0.0)
		{
			return FThrownLight();
		}

		const double GateRadius = Along * FMath::Tan(FMath::DegreesToRadians(State.Zoom / 2.0));
		const FVector2D InGate((ToPlace | (Pose.Beam ^ Pose.Top)) / GateRadius, (ToPlace | Pose.Top) / GateRadius);
		const double Passed = FixtureOptics::TransmissionAt(Image, InGate).GetLuminance();
		const FVector Way = ToPlace.GetSafeNormal();

		return FThrownLight{.Lux = Light.Candelas * Light.Color.GetLuminance() * Passed * FMath::Max(-(Way | Turned), 0.0) / ToPlace.SizeSquared(), .Way = Way};
	}

	/**
	 * The heads of the front flown bank that light the performer's face in a frame, brightest first.
	 */
	TArray<FThrownLight> KeysIn(const Perihelion::FShowFrame& Frame)
	{
		using namespace Perihelion;

		TArray<FThrownLight> Keys;

		for (int32 Head = 0; Head < FixtureCount; ++Head)
		{
			if (RigLayout::Fixtures()[Head].Group == EFixtureGroup::FlownFront)
			{
				if (const FThrownLight Light = LightOf(Frame, Head, PropsLayout::PerformerHead(), FVector::ZAxisVector); Light.Lux > Unlit)
				{
					Keys.Add(Light);
				}
			}
		}

		Keys.Sort([](const FThrownLight& A, const FThrownLight& B) {
			return A.Lux > B.Lux;
		});

		return Keys;
	}

	/**
	 * Those that light it at a beat of the show.
	 */
	TArray<FThrownLight> KeysOnTheFace(const double Beat)
	{
		return KeysIn(FrameAtBeat(Beat));
	}

	/**
	 * The light the front flown bank throws on the performer's face at a beat, lux.
	 */
	double KeyLux(const double Beat)
	{
		double Lux = 0.0;

		for (const FThrownLight& Key : KeysOnTheFace(Beat))
		{
			Lux += Key.Lux;
		}

		return Lux;
	}

	/**
	 * How high over a face the light that falls on it comes from, degrees over the horizon.
	 */
	double ElevationOf(const FThrownLight& Key)
	{
		return FMath::RadiansToDegrees(FMath::Asin(-Key.Way.Y));
	}

	/**
	 * How far to the side of a face that looks straight at the audience
	 * the light comes from, degrees, positive from the audience's right.
	 */
	double SideOf(const FThrownLight& Key)
	{
		return FMath::RadiansToDegrees(FMath::Atan2(-Key.Way.X, -Key.Way.Z));
	}

	/**
	 * The most light the heads that key the performer throw at a beat on any of the places given, turned to the
	 * audience, lux. They are the heads of the front bank that light his face then.
	 */
	double KeySpill(const double Beat, const TConstArrayView<FVector> Places)
	{
		using namespace Perihelion;

		const FShowFrame Frame = FrameAtBeat(Beat);
		double Most = 0.0;

		for (int32 Head = 0; Head < FixtureCount; ++Head)
		{
			const bool bIsKey = RigLayout::Fixtures()[Head].Group == EFixtureGroup::FlownFront && LightOf(Frame, Head, PropsLayout::PerformerHead(), FVector::ZAxisVector).Lux > Unlit;

			for (const FVector& Place : bIsKey ? Places : TConstArrayView<FVector>())
			{
				Most = FMath::Max(Most, LightOf(Frame, Head, Place, FVector::ZAxisVector).Lux);
			}
		}

		return Most;
	}

	/**
	 * The light the gap columns behind the performer throw on his neck at a beat, turned to them and a little up, lux.
	 */
	double BacklightLux(const double Beat)
	{
		using namespace Perihelion;

		const FShowFrame Frame = FrameAtBeat(Beat);
		const FVector Neck = PropsLayout::PerformerHead() - FVector(0.0, 0.15, 0.0);
		double Lux = 0.0;

		for (int32 Head = ReferenceFixtureCount; Head < FixtureCount; ++Head)
		{
			Lux += LightOf(Frame, Head, Neck, FVector(0.0, 0.35, -1.0).GetSafeNormal()).Lux;
		}

		return Lux;
	}

	/**
	 * How near each lit beam of the gap columns passes the performer's head at a beat, metres.
	 */
	TArray<double> PassesByOf(const double Beat)
	{
		using namespace Perihelion;

		const FShowFrame Frame = FrameAtBeat(Beat);
		TArray<double> Passes;

		for (int32 Head = ReferenceFixtureCount; Head < FixtureCount; ++Head)
		{
			const FRigFixture& Fixture = RigLayout::Fixtures()[Head];

			if (RigLights::Output(Frame.Fixtures[Head]) > RigLights::DarkOutput)
			{
				const RigLights::FHeadPose Pose = RigLights::PoseFor(Fixture, Frame.Fixtures[Head], RigLayout::CarrierState(Frame, Fixture.Carrier));
				const FVector ToHead = PropsLayout::PerformerHead() - Pose.Pivot;
				Passes.Add((ToHead - Pose.Beam * (ToHead | Pose.Beam)).Size());
			}
		}

		return Passes;
	}

	/**
	 * Places a quarter of a metre apart over an upright rectangle that faces the audience, by two opposite corners.
	 */
	TArray<FVector> Over(const FVector& Low, const FVector& High)
	{
		constexpr double Apart = 0.25;
		TArray<FVector> Places;

		for (int32 Column = 0; Column <= FMath::FloorToInt32((High.X - Low.X) / Apart); ++Column)
		{
			for (int32 Row = 0; Row <= FMath::FloorToInt32((High.Y - Low.Y) / Apart); ++Row)
			{
				Places.Add(Low + Apart * FVector(Column, Row, 0.0));
			}
		}

		return Places;
	}

	/**
	 * The beats from one to another, both included, a step apart.
	 */
	TArray<double> Beats(const double From, const double To, const double Step)
	{
		TArray<double> Taken;

		for (int32 Index = 0; Index <= FMath::RoundToInt32((To - From) / Step); ++Index)
		{
			Taken.Add(From + Step * Index);
		}

		return Taken;
	}
}

/**
 * How the performer is lit from the front, as a light meter at his face reads it, and what that light leaves alone
 * (`projects/perihelion/docs/design-sheet/crowd-and-performer.md#decision-20`).
 */
BEGIN_DEFINE_SPEC(FKeyLightSpec, "Perihelion.KeyLight", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FKeyLightSpec)

void FKeyLightSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The performer's face"), [this]() {
		It(TEXT("has the design's light in every act, held through its looks, its cues and its hits while the batten flies"), [this]() {
			for (int32 Act = 0; Act < Score::ActCount; ++Act)
			{
				double Least = TNumericLimits<double>::Max();
				double Most = 0.0;

				// Up to the act's last bar, over which the light crosses into the next one's.
				for (const double Beat : Beats(Act * Score::BeatsPerAct, (Act + 1) * Score::BeatsPerAct - Score::BeatsPerBar, BeatStep))
				{
					const double Lux = KeyLux(Beat);
					Least = FMath::Min(Least, Lux);
					Most = FMath::Max(Most, Lux);
				}

				TestTrue(FString::Printf(TEXT("Act %d: %.0f to %.0f lx for %.0f"), Act, Least, Most, FaceLux[Act]), Least >= FaceLux[Act] * (1.0 - LuxTolerance) && Most <= FaceLux[Act] * (1.0 + LuxTolerance));
			}
		});

		It(TEXT("is lit by a key and a weaker fill from either side, from where a front truss hangs: 20 to 45 degrees up and 25 to 45 off to the side"), [this]() {
			for (const double Beat : Beats(0.0, 4 * Score::BeatsPerAct - Score::BeatsPerBar, Score::BeatsPerBar))
			{
				const TArray<FThrownLight> Keys = KeysOnTheFace(Beat);

				if (!TestEqual(FString::Printf(TEXT("Heads on the face at beat %.0f"), Beat), Keys.Num(), 2))
				{
					return;
				}

				for (const FThrownLight& Key : Keys)
				{
					TestTrue(FString::Printf(TEXT("%.1f degrees up at beat %.0f"), ElevationOf(Key), Beat), FMath::IsWithinInclusive(ElevationOf(Key), 20.0, 45.0));
					TestTrue(FString::Printf(TEXT("%.1f degrees to the side at beat %.0f"), SideOf(Key), Beat), FMath::IsWithinInclusive(FMath::Abs(SideOf(Key)), 25.0, 45.0));
				}

				TestTrue(FString::Printf(TEXT("One from either side at beat %.0f"), Beat), SideOf(Keys[0]) * SideOf(Keys[1]) < 0.0);
				TestTrue(FString::Printf(TEXT("A key %.1f times its fill at beat %.0f"), Keys[0].Lux / Keys[1].Lux, Beat), Keys[0].Lux >= 1.8 * Keys[1].Lux);
			}
		});

		It(TEXT("keeps its light through the breath before the drop, when the rig sinks round it"), [this]() {
			for (const double Beat : Beats(93.0, 95.5, BeatStep))
			{
				TestTrue(FString::Printf(TEXT("%.0f lx at beat %.1f"), KeyLux(Beat), Beat), KeyLux(Beat) >= FaceLux[2] * (1.0 - LuxTolerance));
			}
		});
	});

	It(TEXT("has a loaded Score light his face from both sides as the built-in show's first act does"), [this]() {
		const TSharedRef<const FLoadedScore> Loaded = ScoreExamples::LoadPair(TEXT("short"));
		const TArray<FThrownLight> Keys = KeysIn(Loaded->RigFrom(Loaded->StateAt(0.0)));

		if (TestEqual(TEXT("Heads on the face"), Keys.Num(), 2))
		{
			const double Lux = Keys[0].Lux + Keys[1].Lux;
			TestTrue(FString::Printf(TEXT("%.0f lx for %.0f"), Lux, FaceLux[0]), FMath::IsNearlyEqual(Lux, FaceLux[0], FaceLux[0] * LuxTolerance));
			TestTrue(FString::Printf(TEXT("A key %.1f times its fill, from the other side"), Keys[0].Lux / Keys[1].Lux), Keys[0].Lux >= 1.8 * Keys[1].Lux && SideOf(Keys[0]) * SideOf(Keys[1]) < 0.0);
		}
	});

	Describe(TEXT("The performer's back"), [this]() {
		It(TEXT("is burnt by none of the gap columns through the build and its blade: they throw less on it than his key does on his face"), [this]() {
			for (const double Beat : Beats(72.0, 80.0, BeatStep))
			{
				const double Lux = BacklightLux(Beat);
				TestTrue(FString::Printf(TEXT("%.0f lx at beat %.1f"), Lux, Beat), Lux <= FaceLux[2]);
			}
		});

		It(TEXT("stands in a ring of beams in the build, which pass him by 1.5 to 3.5 metres"), [this]() {
			// From the act's third bar on, once its first two have turned them there, and in the blade.
			for (const double Beat : {72.5, 76.6})
			{
				const TArray<double> Passes = PassesByOf(Beat);
				TestTrue(FString::Printf(TEXT("%d beams at beat %.1f"), Passes.Num(), Beat), Passes.Num() >= 10);

				for (const double Metres : Passes)
				{
					TestTrue(FString::Printf(TEXT("%.2f m at beat %.1f"), Metres, Beat), FMath::IsWithinInclusive(Metres, 1.5, 3.5));
				}
			}
		});
	});

	Describe(TEXT("The light on the performer"), [this]() {
		It(TEXT("is cut off the LED wall behind him and the booth's screens before him"), [this]() {
			const TArray<FVector> Wall = Over(FVector(-13.0, VenueLayout::ScreenCentreHeight - Backdrop::WallHeight / 2.0, -16.9), FVector(13.0, VenueLayout::ScreenCentreHeight + Backdrop::WallHeight / 2.0, -16.9));
			const double ScreensZ = VenueLayout::BoothBlockCentre.Z + VenueLayout::BoothBlockSize.Z / 2.0;
			const TArray<FVector> Screens = Over(FVector(-4.4, VenueLayout::DeckTop, ScreensZ), FVector(4.4, VenueLayout::BoothDeskTop - 0.1, ScreensZ));

			for (const double Beat : Beats(0.0, 4 * Score::BeatsPerAct - Score::BeatsPerBar, Score::BeatsPerBar))
			{
				TestTrue(FString::Printf(TEXT("%.2f lx on the wall at beat %.0f"), KeySpill(Beat, Wall), Beat), KeySpill(Beat, Wall) <= Unlit);
				TestTrue(FString::Printf(TEXT("%.2f lx on the booth's screens at beat %.0f"), KeySpill(Beat, Screens), Beat), KeySpill(Beat, Screens) <= Unlit);
			}

			TestTrue(TEXT("There is a key to cut"), KeyLux(8.0) > Unlit);
		});

		It(TEXT("reaches his hands on the decks"), [this]() {
			const FVector Hands(0.0, VenueLayout::BoothDeskTop + 0.15, -2.6);

			for (const double Beat : {8.0, 48.0, 72.0, 104.0})
			{
				double Lux = 0.0;
				const FShowFrame Frame = FrameAtBeat(Beat);

				for (int32 Head = 0; Head < FixtureCount; ++Head)
				{
					Lux += RigLayout::Fixtures()[Head].Group == EFixtureGroup::FlownFront ? LightOf(Frame, Head, Hands, FVector::ZAxisVector).Lux : 0.0;
				}

				TestTrue(FString::Printf(TEXT("%.0f lx at beat %.0f"), Lux, Beat), Lux >= 0.5 * KeyLux(Beat) && Lux > Unlit);
			}
		});
	});
}

#endif
