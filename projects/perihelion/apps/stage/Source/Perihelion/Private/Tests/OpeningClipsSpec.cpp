#include "Misc/AutomationTest.h"

#include "Misc/FileHelper.h"

#include "Clips/HeadPart.h"
#include "Clips/TrussPart.h"
#include "RigLayout.h"
#include "RigLights.h"
#include "Score/Opening.h"
#include "Score/OpeningClips.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The opening's own Score: the file the stage brings, and how its Clips lie over what the show begins with.
 */
BEGIN_DEFINE_SPEC(FOpeningClipsSpec, "Perihelion.OpeningClips", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FOpeningClipsSpec)

namespace
{
	using namespace Perihelion;

	/**
	 * A beat at which the sun shines on both sides of the hall.
	 */
	constexpr double Sunlit = 21.5;

	/**
	 * Heads that are dark, and stand as no Clip of the opening has them.
	 */
	TArray<FFixtureState> DarkHeads()
	{
		TArray<FFixtureState> Heads;

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			FFixtureState& Head = Heads.Add_GetRef(FHeadPart::AtRest(Id));
			Head.Dimmer = 0.0;
			Head.Pan = 12.0;
			Head.Tilt = 34.0;
			Head.Iris = 0.5;
		}

		return Heads;
	}

	/**
	 * Trusses that hang some metres above where the Rig has them, and lean.
	 */
	TArray<FTrussState> HungAbove(const double Metres)
	{
		TArray<FTrussState> Trusses;

		for (int32 Index = 0; Index < MovingCarrierCount; ++Index)
		{
			Trusses.Add({.Height = FTrussPart::AtRest(Index).Height + Metres, .Tilt = 7.0});
		}

		return Trusses;
	}
}

void FOpeningClipsSpec::Define()
{
	It(TEXT("is a file the stage brings, and is read for the opening's own beats"), [this]() {
		TArray<uint8> Bytes;
		TestTrue(TEXT("The file is there"), FFileHelper::LoadFileToArray(Bytes, *FOpeningClips::File()));
		const TValueOrError<FScoreDocument, FRefusal> Read = FOpeningClips::Read(Bytes);

		if (TestTrue(Read.HasError() ? *Read.GetError().Message : TEXT("It is read"), Read.HasValue()))
		{
			TestTrue(TEXT("It plays heads"), !Read.GetValue().Heads.IsEmpty());
			TestTrue(TEXT("It plays trusses"), !Read.GetValue().Trusses.IsEmpty());
		}
	});

	It(TEXT("lights the lamps beside the picture alone, and leaves every other as it stands"), [this]() {
		TArray<FFixtureState> Heads = DarkHeads();
		FOpeningClips::Get().Light(Sunlit, Heads);

		for (int32 Id = 0; Id < FixtureCount; ++Id)
		{
			const FRigFixture& Fixture = RigLayout::Fixtures()[Id];
			const bool bIsBeside = Fixture.Group == EFixtureGroup::Ladders || (Fixture.Group == EFixtureGroup::BackRow && FMath::Abs(Fixture.Cell) > 11.0);
			const FString Which = FString::Printf(TEXT("Head %d"), Id);
			TestEqual(Which + TEXT(" is lit"), RigLights::Output(Heads[Id]) > 0.0, bIsBeside);
			TestEqual(Which + TEXT(" stands"), Heads[Id].Pan == 12.0 && Heads[Id].Tilt == 34.0, !bIsBeside);
			TestEqual(Which + TEXT(", what no Clip sets"), Heads[Id].Iris, 0.5);
		}
	});

	It(TEXT("raises every truss from below where the show has it, whatever that is"), [this]() {
		for (const double Above : {0.0, 1.5})
		{
			TArray<FTrussState> Waiting = HungAbove(Above);
			TArray<FTrussState> Risen = HungAbove(Above);
			FOpeningClips::Get().Hang(0.0, Waiting);
			FOpeningClips::Get().Hang(Opening::BlackBeat, Risen);

			for (int32 Index = 0; Index < MovingCarrierCount; ++Index)
			{
				const bool bIsRail = RigLayout::MovingCarriers()[Index].Kind == ECarrierKind::Rail;
				const double Rest = FTrussPart::AtRest(Index).Height + Above;
				const FString Which = FString::Printf(TEXT("Truss %d, %g m above its rest, "), Index, Above);
				TestEqual(Which + TEXT("waits, m"), Waiting[Index].Height, Rest - (bIsRail ? 1.0 : 4.5), 1e-6);
				TestEqual(Which + TEXT("leans as it waits, degrees"), Waiting[Index].Tilt, bIsRail ? 7.0 : 0.0, 1e-6);
				TestEqual(Which + TEXT("has risen, m"), Risen[Index].Height, Rest, 1e-6);
				TestEqual(Which + TEXT("leans then, degrees"), Risen[Index].Tilt, 7.0, 1e-6);
			}
		}
	});

	It(TEXT("shows nothing of its own without a document"), [this]() {
		const FOpeningClips None;
		TArray<FFixtureState> Heads = DarkHeads();
		TArray<FTrussState> Trusses = HungAbove(1.5);
		None.Light(Sunlit, Heads);
		None.Hang(0.0, Trusses);
		TestTrue(TEXT("The heads"), Heads == DarkHeads());
		TestTrue(TEXT("The trusses"), Trusses == HungAbove(1.5));
	});
}

#endif
