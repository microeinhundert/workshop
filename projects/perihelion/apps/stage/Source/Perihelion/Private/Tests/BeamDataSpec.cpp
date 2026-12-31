#include "Misc/AutomationTest.h"

#include "LaserBeams.h"
#include "RigLights.h"
#include "Stage/HlslNames.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The shaders' text that reads a head's beam and a laser's stretch from rows of four numbers.
 */
namespace Perihelion::BeamDataText
{
	using namespace HlslNames;

#include "StageBeamData.ush"
#include "StageLaserData.ush"
}

/**
 * What the shaders of the confetti and of the dust read of a beam's instance, against where the instance holds it.
 */
BEGIN_DEFINE_SPEC(FBeamDataSpec, "Perihelion.BeamData", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * How many rows the shaders read.
 */
static constexpr int32 RowCount = 6;

/**
 * An instance's numbers in the shaders' rows, each number its own place in
 * the data, so what a shader reads says from where it read it.
 */
struct FNumbered
{
	/**
	 * The rows.
	 */
	Perihelion::HlslNames::float4 Rows[RowCount];

	/**
	 * Fills them.
	 */
	FNumbered()
	{
		for (int32 Row = 0; Row < RowCount; ++Row)
		{
			const float First = 4.0f * static_cast<float>(Row);
			Rows[Row] = {First, First + 1.0f, First + 2.0f, First + 3.0f};
		}
	}
};

/**
 * Tests that a shader read one number from its place.
 */
void TestPlace(const TCHAR* const What, const float Read, const int32 Place)
{
	TestEqual(What, FMath::RoundToInt32(Read), Place);
}

/**
 * Tests that it read two numbers from a place and the one after it.
 */
void TestPlace(const TCHAR* const What, const Perihelion::HlslNames::float2& Read, const int32 Place)
{
	TestPlace(What, Read.x, Place);
	TestPlace(What, Read.y, Place + 1);
}

/**
 * Tests that it read three numbers from a place on.
 */
void TestPlace(const TCHAR* const What, const Perihelion::HlslNames::float3& Read, const int32 Place)
{
	TestPlace(What, Read.x, Place);
	TestPlace(What, Read.y, Place + 1);
	TestPlace(What, Read.z, Place + 2);
}

END_DEFINE_SPEC(FBeamDataSpec)

void FBeamDataSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("reads each number of a head's beam where its instance holds it"), [this]() {
		using namespace RigLights;
		FNumbered Numbered;
		const BeamDataText::FStageBeamData Beam = BeamDataText::StageBeamDataOf(Numbered.Rows);
		TestEqual(TEXT("The rows hold all of it"), 4 * RowCount, BeamDataFloats);
		TestPlace(TEXT("Apex"), Beam.Cone.Apex, BeamApexData);
		TestPlace(TEXT("Axis"), Beam.Cone.Axis, BeamAxisData);
		TestPlace(TEXT("The field's tangent"), Beam.Cone.TanField, BeamTanHalfAngleData);
		TestPlace(TEXT("Start"), Beam.Cone.Start, BeamStartData);
		TestPlace(TEXT("End"), Beam.Cone.End, BeamEndData);
		TestPlace(TEXT("Intensity"), Beam.Intensity, BeamIntensityData);
		TestPlace(TEXT("The image's right"), Beam.Right, BeamImageRightData);
		TestPlace(TEXT("Its tile"), Beam.Tile, BeamTileData);
		TestPlace(TEXT("The flat share"), Beam.FlatShare, BeamFlatShareData);
		TestPlace(TEXT("Focus"), Beam.Focus, BeamFocusData);
		TestPlace(TEXT("The frosts' share"), Beam.FrostShare, BeamFrostShareData);
		TestPlace(TEXT("Their spread"), Beam.FrostSpread, BeamFrostSpreadData);
		TestPlace(TEXT("Where the cut begins"), Beam.Cut.x, BeamCutFromData);
		TestPlace(TEXT("Where it ends"), Beam.Cut.y, BeamCutToData);
		TestPlace(TEXT("What passes it"), Beam.Cut.z, BeamCutPassesData);
		TestPlace(TEXT("Head"), Beam.Head, BeamHeadData);
	});

	It(TEXT("reads each number of a laser's stretch where its instance holds it"), [this]() {
		using namespace LaserBeams;
		FNumbered Numbered;
		const BeamDataText::FStageLaserData Laser = BeamDataText::StageLaserDataOf(Numbered.Rows);
		TestPlace(TEXT("Aperture"), Laser.Aperture, ApertureData);
		TestPlace(TEXT("The first edge"), Laser.From, FromData);
		TestPlace(TEXT("The other"), Laser.To, ToData);
		TestPlace(TEXT("How far the first runs"), Laser.Hall.x, FromReachData);
		TestPlace(TEXT("How far the other does"), Laser.Hall.y, ToReachData);
		TestPlace(TEXT("Flux"), Laser.Flux, FluxData);
		TestPlace(TEXT("Its run of the reach texture"), Laser.Run, RunData);
	});
}

#endif
