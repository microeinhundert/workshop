#include "Score/JetLight.h"

#include "PropsLayout.h"
#include "Score.h"
#include "Score/Envelope.h"

namespace Perihelion::Score
{
	namespace
	{
		/**
		 * The level a plume is lit at, 0 to 1 of a head's full output, the seconds the light takes to rise
		 * with the blast, and those it takes to go with the cloud that hangs once the valve has closed.
		 */
		constexpr double PlumeLevel = 0.1;
		constexpr double RiseSeconds = 0.3;
		constexpr double HangSeconds = 2.4;

		/**
		 * How high over its nozzle a plume's middle stands, metres: half of the 6 to 7 m its head rises to.
		 */
		constexpr double MiddleHeight = 3.5;

		/**
		 * How far apart the rear truss's heads hang, metres: the two within
		 * this of a nozzle's place across the stage hang on either side of it.
		 */
		constexpr double HeadPitch = 1.2;

		/**
		 * The beats a head takes onto its jet's mark or off it: 2.8 s.
		 */
		constexpr double MarkBeats = 6.0;

		/**
		 * The beat the heads start for their marks, under the drop's last cue, which leaves
		 * the rear truss dark; they stand on them a beat before the finale's first blast.
		 */
		constexpr double MarkBeat = 4.0 * BeatsPerAct - MarkBeats - 1.0;

		/**
		 * The beats the heads leave their marks at: the outer jets' after act 4's last blast, in
		 * time for the blade, and the inner jets', which blast through act 5, after the show's last.
		 */
		constexpr double OuterLeaveBeat = 5.0 * BeatsPerAct - MarkBeats;
		constexpr double InnerLeaveBeat = 6.0 * BeatsPerAct - MarkBeats;

		/**
		 * The jets on each side of the stage, the one nearest the centre first.
		 */
		constexpr int32 JetsPerSide = JetCount / 2;

		/**
		 * The nozzles, metres in the stage plan, in the jets' order.
		 */
		const TArray<FVector>& Nozzles()
		{
			static const TArray<FVector> Built = PropsLayout::Co2Nozzles();

			return Built;
		}

		/**
		 * The jet a head lights, or `INDEX_NONE`.
		 */
		int32 JetOf(const FRigFixture& Fixture)
		{
			const int32 Nearest = Nozzles().IndexOfByPredicate([&Fixture](const FVector& Nozzle) {
				return FMath::Abs(Nozzle.X - Fixture.PlanPosition.X) < HeadPitch;
			});

			return Fixture.Group == EFixtureGroup::RearTruss ? Nearest : INDEX_NONE;
		}
	}

	bool LightsAJet(const FRigFixture& Fixture)
	{
		return JetOf(Fixture) != INDEX_NONE;
	}

	FJetLight JetLightAt(const FShowState& State, const FRigFixture& Fixture)
	{
		const int32 Jet = JetOf(Fixture);

		if (Jet == INDEX_NONE)
		{
			return FJetLight();
		}

		const double Beat = State.Clock.Beat;
		const double LeaveBeat = Jet % JetsPerSide == 0 ? InnerLeaveBeat : OuterLeaveBeat;
		const FDeviceShot& Shot = State.Effects.Devices.Co2Jets[Jet].Shot;
		const double Blast = Shot.bHasFired ? Envelope::SoftFade(Shot.SinceFiredSeconds, 0.0, RiseSeconds) * (1.0 - Envelope::SoftFade(Shot.SinceFiredSeconds, Shot.DurationSeconds, Shot.DurationSeconds + HangSeconds)) : 0.0;

		return FJetLight{
			.Share = Envelope::SoftFade(Beat, MarkBeat, MarkBeat + MarkBeats) * (1.0 - Envelope::SoftFade(Beat, LeaveBeat, LeaveBeat + MarkBeats)),
			.Level = PlumeLevel * Blast,
			.Middle = Nozzles()[Jet] + FVector(0.0, MiddleHeight, 0.0),
		};
	}
}
