#include "Misc/AutomationTest.h"

#include "BeamCut.h"
#include "PlumeBlock.h"
#include "RigLights.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{

	/**
	 * What a CO2 jet's fog takes out of a beam, against what fog of a known thickness lets through. Positions are
	 * metres on the stage plan.
	 */
	BEGIN_DEFINE_SPEC(FBeamCutSpec, "Perihelion.BeamCut", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

	/**
	 * A round cloud 4 m up whose fog falls to e⁻² of its middle's a metre off, as thick at its middle as asked, per
	 * metre.
	 */
	static Perihelion::PlumeBlock::FPlume Cloud(const double Extinction)
	{
		return {.CapCentre = FVector(0.0, 4.0, 0.0), .CapRadius = 1.0, .CapHalfHeight = 1.0, .CapExtinction = Extinction, .Albedo = 1.0};
	}

	/**
	 * A narrow beam from 10 m to the left at a height, level to the right, 40 m long.
	 */
	static Perihelion::RigLights::FHeadBeam LevelAt(const double Height)
	{
		return {.Apex = FVector(-10.0, Height, 0.0), .Axis = FVector::XAxisVector, .TanHalfAngle = 0.01, .Start = 1.0, .End = 40.0};
	}

	END_DEFINE_SPEC(FBeamCutSpec)

	void FBeamCutSpec::Define()
	{
		using namespace Perihelion;

		It(TEXT("lets through a cloud's middle what its thickness lets through: e to the minus of the fog's sum along the way"), [this]() {
			// A Gaussian exp(-2 x²) sums to √(π/2) = 1.2533 over the whole axis.
			const double Expected = FMath::Exp(-0.5 * FMath::Sqrt(UE_DOUBLE_HALF_PI));
			const BeamCut::FBeamCut Cut = BeamCut::CutBy({Cloud(0.5)}, LevelAt(4.0));

			TestEqual(TEXT("The share that passes"), Cut.Passes, Expected, 0.02);
		});

		It(TEXT("cuts the beam where the cloud stands: from its near side to its far one, 9 to 11 m on"), [this]() {
			const BeamCut::FBeamCut Cut = BeamCut::CutBy({Cloud(0.5)}, LevelAt(4.0));

			TestTrue(FString::Printf(TEXT("Begins %.1f m on"), Cut.From), Cut.From > 8.4 && Cut.From < 9.6);
			TestTrue(FString::Printf(TEXT("Is done %.1f m on"), Cut.To), Cut.To > 10.4 && Cut.To < 11.6);
		});

		It(TEXT("leaves a beam that passes 3 m over the cloud, or ends before it, whole"), [this]() {
			RigLights::FHeadBeam Short = LevelAt(4.0);
			Short.End = 6.0;

			TestEqual(TEXT("Over it"), BeamCut::CutBy({Cloud(0.5)}, LevelAt(7.0)).Passes, 1.0);
			TestEqual(TEXT("Short of it"), BeamCut::CutBy({Cloud(0.5)}, Short).Passes, 1.0);
			TestEqual(TEXT("With no cloud"), BeamCut::CutBy({}, LevelAt(4.0)).Passes, 1.0);
		});

		It(TEXT("takes less of a wide wash than of a narrow beam, whose whole field the cloud fills"), [this]() {
			RigLights::FHeadBeam Wash = LevelAt(4.0);
			Wash.TanHalfAngle = 0.4;

			TestTrue(TEXT("The wash passes more"), BeamCut::CutBy({Cloud(2.0)}, Wash).Passes > BeamCut::CutBy({Cloud(2.0)}, LevelAt(4.0)).Passes + 0.3);
		});

		It(TEXT("cuts a beam through two clouds by both, from the first to the last"), [this]() {
			PlumeBlock::FPlume Second = Cloud(0.5);
			Second.CapCentre.X = 8.0;
			const double One = BeamCut::CutBy({Cloud(0.5)}, LevelAt(4.0)).Passes;
			const BeamCut::FBeamCut Both = BeamCut::CutBy({Cloud(0.5), Second}, LevelAt(4.0));

			TestEqual(TEXT("The share that passes both"), Both.Passes, One * One, 0.01);
			TestTrue(TEXT("From the first to the second"), Both.From < 9.6 && Both.To > 18.4);
		});

		It(TEXT("lets through the smoke machines' smoke what does not stray in it, and all of a beam that passes beside it"), [this]() {
			// A Gaussian of deviation half a metre sums to 1.2533 over the whole axis; 27 % of what it stops leaves the
			// beam for good (`projects/perihelion/docs/research/hall-air.md`: an anisotropy of 0.73).
			const SmokePlume::FPuff Puff = {.Middle = FVector(0.0, 4.0, 0.0), .Across = 0.5, .Along = 0.5, .Extinction = 4.0};
			const TArray<BeamCut::FSmokeCloud> Clouds = BeamCut::CloudsOf(MakeArrayView(&Puff, 1));

			TestEqual(TEXT("The share that passes"), BeamCut::PassesSmoke(Clouds, LevelAt(4.0)), FMath::Exp(-0.27 * 4.0 * 1.2533), 0.02);
			TestEqual(TEXT("Beside it"), BeamCut::PassesSmoke(Clouds, LevelAt(7.0)), 1.0);
			TestEqual(TEXT("With no smoke"), BeamCut::PassesSmoke({}, LevelAt(4.0)), 1.0);
		});
	}
}

#endif
