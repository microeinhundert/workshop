#include "Misc/AutomationTest.h"

#include "Engine/Engine.h"
#include "Engine/World.h"
#include "Materials/MaterialParameterCollectionInstance.h"

#include "Co2Plume.h"
#include "EffectDevices.h"
#include "PerihelionStage.h"
#include "PlumeBlock.h"
#include "PropsLayout.h"
#include "Score.h"
#include "StagePart.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FPlumeBlockSpec, "Perihelion.PlumeBlock", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The world the stage stands in while a test runs.
 */
UWorld* World = nullptr;

/**
 * The stage.
 */
APerihelionStage* Stage = nullptr;

/**
 * How long the show's valve stays open, seconds.
 */
static constexpr double Valve = 2.0;

/**
 * A shot fired some seconds ago, its valve open for the show's time.
 */
static Perihelion::FDeviceShot ShotAt(const double SinceFiredSeconds)
{
	return Perihelion::FDeviceShot{.bHasFired = true, .SinceFiredSeconds = SinceFiredSeconds, .DurationSeconds = Valve};
}

/**
 * The plume of a jet that stands at the plan's origin, some seconds after it fired; an empty one, with a failure, where there is none.
 */
Perihelion::PlumeBlock::FPlume PlumeAt(const double SinceFiredSeconds)
{
	const TOptional<Perihelion::PlumeBlock::FPlume> Plume = Perihelion::PlumeBlock::JetPlumeAt(ShotAt(SinceFiredSeconds), FVector::ZeroVector);
	TestTrue(*FString::Printf(TEXT("a plume stands %.2f s after the shot"), SinceFiredSeconds), Plume.IsSet());

	return Plume.Get({});
}

/**
 * The area a plume hides in all, square metres, as its header describes it to a beam: the stem's density integrated across its Gaussian and up its length, and the cap's over its ellipsoid.
 */
static double HiddenArea(const Perihelion::PlumeBlock::FPlume& Plume)
{
	const double Stem = Plume.StemExtinction > 0.0 ? Plume.StemExtinction * UE_DOUBLE_HALF_PI * FMath::Square(Plume.StemRadius) * -Plume.StallLength * FMath::Loge(1.0 - Plume.StemLength / Plume.StallLength) : 0.0;
	const double Cap = Plume.CapExtinction * FMath::Pow(UE_DOUBLE_HALF_PI, 1.5) * FMath::Square(Plume.CapRadius) * Plume.CapHalfHeight;

	return Stem + Cap;
}

/**
 * How much light a plume stops across its axis at a height over its foot, as an optical depth.
 */
static double DepthAcross(const Perihelion::PlumeBlock::FPlume& Plume, const double Height)
{
	const double Radius = Plume.StemRadius + Plume.StemSpread * Height;
	const double Axis = Plume.StemExtinction * FMath::Square(Plume.StemRadius / Radius) / (1.0 - Height / Plume.StallLength);

	return Axis * Radius * FMath::Sqrt(UE_DOUBLE_HALF_PI);
}

/**
 * Hands a frame of the score, with the devices as given, to every part of the stage, as its tick does.
 */
void Show(const Perihelion::FEffectDevicesState& Devices, const bool bIsSolo) const
{
	Perihelion::FShowFrame Frame = Perihelion::Score::FrameAt(20.0, bIsSolo);
	Frame.Show.Effects.Devices = Devices;

	for (UPerihelionStagePart* const Part : TInlineComponentArray<UPerihelionStagePart*>(Stage))
	{
		Part->ShowFrame(Frame);
	}
}

END_DEFINE_SPEC(FPlumeBlockSpec)

void FPlumeBlockSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("A CO2 jet's plume"), [this]() {
		It(TEXT("lets out 28 m² of white a second, the snow 29 % of half a kilogram of flashing liquid makes"), [this]() {
			TestEqual(TEXT("hidden area a second, m²"), Co2Plume::HiddenSquareMetresPerSecond(), 27.8, 0.2);
		});

		It(TEXT("holds in what a beam reads all the snow the valve has let out, until it begins to sublime"), [this]() {
			for (const double Seconds : {0.05, 0.1, 0.2})
			{
				const double LetOut = 27.8 * Seconds;
				TestEqual(*FString::Printf(TEXT("hidden area %.2f s into the shot, m²"), Seconds), HiddenArea(PlumeAt(Seconds)), LetOut, LetOut * 0.06);
			}
		});

		It(TEXT("shoots up: 3 m of it stand a tenth of a second after the valve opened"), [this]() {
			TestEqual(TEXT("the column's height, m"), PlumeAt(0.1).StemLength, 2.95, 0.1);
		});

		It(TEXT("stands a cone on the nozzle that is white at its foot and seen through higher up"), [this]() {
			const PlumeBlock::FPlume Plume = PlumeAt(1.0);

			TestTrue(TEXT("its foot, on the outlet"), Plume.StemBase.IsNearlyZero(0.01));
			TestTrue(FString::Printf(TEXT("its radius there, %.3f m, the nozzle's"), Plume.StemRadius), Plume.StemRadius > 0.02 && Plume.StemRadius < 0.06);
			TestTrue(FString::Printf(TEXT("its height, %.2f m"), Plume.StemLength), Plume.StemLength > 4.5 && Plume.StemLength < 6.5);
			TestTrue(TEXT("it ends before the air would have stopped it"), Plume.StemLength < Plume.StallLength);
			TestTrue(*FString::Printf(TEXT("less than a twentieth shows through half a metre up: optical depth %.1f"), DepthAcross(Plume, 0.5)), DepthAcross(Plume, 0.5) > FMath::Loge(20.0));

			for (const double Height : {3.0, 4.0})
			{
				const double Depth = DepthAcross(Plume, Height);
				TestTrue(*FString::Printf(TEXT("a tenth to a third shows through %.0f m up: optical depth %.1f"), Height, Depth), Depth > FMath::Loge(3.0) && Depth < FMath::Loge(10.0));
			}
		});

		It(TEXT("goes on into a loose head no wider than the cone under it, its top at the 7 to 8 m the jet reaches"), [this]() {
			const PlumeBlock::FPlume Plume = PlumeAt(1.5);
			const double Top = Plume.CapCentre.Y + Plume.CapHalfHeight;
			const double ConeRadius = Plume.StemRadius + Plume.StemSpread * Plume.StemLength;

			TestTrue(FString::Printf(TEXT("the head's top, %.2f m up"), Top), Top > 7.0 && Top < 8.0);
			TestTrue(TEXT("over the nozzle"), FMath::IsNearlyZero(Plume.CapCentre.X) && FMath::IsNearlyZero(Plume.CapCentre.Z));
			TestTrue(FString::Printf(TEXT("its radius, %.2f m, and the cone's, %.2f m"), Plume.CapRadius, ConeRadius), Plume.CapRadius < 1.25 * ConeRadius);
		});

		It(TEXT("lets go of the nozzle as the valve closes, then hangs, sinks and thins, gone within two seconds and a half"), [this]() {
			const PlumeBlock::FPlume Closing = PlumeAt(Valve + 0.1);
			const PlumeBlock::FPlume Hanging = PlumeAt(Valve + 0.6);
			const PlumeBlock::FPlume Thinning = PlumeAt(Valve + 1.8);

			TestTrue(TEXT("the column's foot rises as its last fog flies up"), Closing.StemExtinction > 0.0 && Closing.StemBase.Y > 1.5);
			TestEqual(TEXT("then the column is gone"), Hanging.StemExtinction, 0.0);
			TestTrue(TEXT("the cloud hangs"), Hanging.CapExtinction > 0.0);
			TestTrue(TEXT("and sinks"), Thinning.CapCentre.Y < Hanging.CapCentre.Y - 0.3);
			TestTrue(TEXT("as it thins to less than a third"), HiddenArea(Thinning) < HiddenArea(Hanging) / 3.0);
			TestFalse(TEXT("and is gone"), PlumeBlock::JetPlumeAt(ShotAt(Valve + 2.5), FVector::ZeroVector).IsSet());
			TestFalse(TEXT("a jet that never fired has none"), PlumeBlock::JetPlumeAt(FDeviceShot(), FVector::ZeroVector).IsSet());
		});
	});

	Describe(TEXT("The plumes' block"), [this]() {
		It(TEXT("lays the plumes that show out from the first, four vectors each, as its header's table says"), [this]() {
			const TArray<FVector> Outlets = {FVector(1.0, 0.0, 0.0), FVector(2.0, 0.0, 0.0), FVector(3.0, 1.5, 5.0), FVector(4.0, 0.0, 0.0), FVector(5.0, 1.5, 5.0), FVector(6.0, 0.0, 0.0)};
			FEffectDevicesState Devices;
			Devices.Co2Jets[2] = FCo2JetState{.bIsArmed = true, .Shot = ShotAt(1.0)};
			Devices.Co2Jets[4] = FCo2JetState{.bIsArmed = true, .Shot = ShotAt(3.0)};
			const PlumeBlock::FBlock Block = PlumeBlock::BlockOf(Devices, Outlets);

			if (!TestEqual(TEXT("plumes that show"), Block.Count, 2))
			{
				return;
			}

			const PlumeBlock::FPlume Expected[] = {PlumeBlock::JetPlumeAt(ShotAt(1.0), Outlets[2]).Get({}), PlumeBlock::JetPlumeAt(ShotAt(3.0), Outlets[4]).Get({})};

			for (int32 Plume = 0; Plume < Block.Count; ++Plume)
			{
				const PlumeBlock::FPlume& Shape = Expected[Plume];
				const FVector4f Vectors[] = {
					FVector4f(FVector3f(Shape.StemBase), static_cast<float>(Shape.StemRadius)),
					FVector4f(FVector3f(FVector(Shape.StemSpread, Shape.StemLength, Shape.StemExtinction)), static_cast<float>(Shape.StallLength)),
					FVector4f(FVector3f(Shape.CapCentre), static_cast<float>(Shape.CapRadius)),
					FVector4f(FVector3f(FVector(Shape.CapHalfHeight, Shape.CapExtinction, Shape.Albedo)), static_cast<float>(Shape.Anisotropy)),
				};

				for (int32 Vector = 0; Vector < PlumeBlock::VectorsPerPlume; ++Vector)
				{
					TestTrue(*FString::Printf(TEXT("plume %d's vector %d"), Plume, Vector), Block.Vectors[Plume * PlumeBlock::VectorsPerPlume + Vector].Equals(Vectors[Vector], 0.0f));
				}
			}

			TestTrue(TEXT("the first plume is the third jet's, on its outlet"), FMath::IsNearlyEqual(Block.Vectors[0].X, 3.0f, 0.01f) && FMath::IsNearlyEqual(Block.Vectors[0].Y, 1.5f, 0.01f) && FMath::IsNearlyEqual(Block.Vectors[0].Z, 5.0f, 0.01f));
			TestEqual(TEXT("a fog's albedo"), static_cast<double>(Block.Vectors[3].Z), 1.0, 1e-6);
			TestEqual(TEXT("its anisotropy"), static_cast<double>(Block.Vectors[3].W), 0.8, 1e-6);
		});

		It(TEXT("is empty while no device shows a plume"), [this]() {
			TestEqual(TEXT("plumes that show"), PlumeBlock::BlockOf(FEffectDevicesState(), PropsLayout::Co2Nozzles()).Count, 0);
		});
	});

	Describe(TEXT("The plumes the beams read"), [this]() {
		BeforeEach([this]() {
			World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("PlumeBlockSpec"));
			GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
			Stage = World->SpawnActor<APerihelionStage>();
		});

		AfterEach([this]() {
			GEngine->DestroyWorldContext(World);
			World->DestroyWorld(false);
			World = nullptr;
			Stage = nullptr;
		});

		It(TEXT("follow the jets frame by frame, and are none once the fog is out and in the solo View"), [this]() {
			const UMaterialParameterCollectionInstance* const Plumes = World->GetParameterCollectionInstance(PlumeBlock::FindCollection());

			if (!TestNotNull(TEXT("the plumes' collection, as the Generator writes it"), Plumes))
			{
				return;
			}

			const auto CountShown = [Plumes]() {
				float Count = -1.0f;
				Plumes->GetScalarParameterValue(PlumeBlock::Count, Count);

				return Count;
			};

			FEffectDevicesState Devices;
			Devices.Co2Jets[4] = FCo2JetState{.bIsArmed = true, .Shot = ShotAt(0.6)};
			Show(Devices, false);
			TestEqual(TEXT("plumes while a jet fires"), CountShown(), 1.0f);

			FLinearColor Base;
			Plumes->GetVectorParameterValue(FName(PlumeBlock::VectorName(0, 0)), Base);
			const FVector Outlet = PropsLayout::Co2Nozzles()[4] + FVector(0.0, 0.341, 0.0);
			TestTrue(TEXT("the column's foot, on the fifth jet's outlet"), FVector(Base.R, Base.G, Base.B).Equals(Outlet, 0.01));

			Devices.Co2Jets[1] = FCo2JetState{.bIsArmed = true, .Shot = ShotAt(2.6)};
			Show(Devices, false);
			TestEqual(TEXT("plumes with a second jet's cloud"), CountShown(), 2.0f);

			Show(Devices, true);
			TestEqual(TEXT("plumes in the solo View"), CountShown(), 0.0f);

			Devices.Co2Jets[1].Shot = ShotAt(30.0);
			Devices.Co2Jets[4].Shot = ShotAt(30.0);
			Show(Devices, false);
			TestEqual(TEXT("plumes once the fog is out"), CountShown(), 0.0f);
		});
	});
}

#endif
