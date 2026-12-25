#include "Misc/AutomationTest.h"

#include "Light/SmokeLobes.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The block of lobes a plume's edge is cut by, which repeats through the smoke.
 */
BEGIN_DEFINE_SPEC(FSmokeLobesSpec, "Perihelion.SmokeLobes", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FSmokeLobesSpec)

void FSmokeLobesSpec::Define()
{
	It(TEXT("repeats without a seam, its heights about the middle the shaders cut the smoke by"), [this]() {
		constexpr int32 Size = 48;
		const TArray<float> Heights = Perihelion::SmokeLobes::Build(Size);

		if (!TestEqual(TEXT("Voxels"), Heights.Num(), Size * Size * Size))
		{
			return;
		}

		/**
		 * The mean step from one slice across the block to the next.
		 */
		const auto StepFrom = [&Heights](const int32 Slice) {
			double Sum = 0.0;

			for (int32 Z = 0; Z < Size; ++Z)
			{
				for (int32 Y = 0; Y < Size; ++Y)
				{
					const int32 Row = (Z * Size + Y) * Size;
					Sum += FMath::Abs(Heights[Row + Slice] - Heights[Row + (Slice + 1) % Size]);
				}
			}

			return Sum / (Size * Size);
		};
		double Within = 0.0;
		double Mean = 0.0;
		float Lowest = 1.0f;
		float Highest = 0.0f;

		for (int32 Slice = 0; Slice < Size - 1; ++Slice)
		{
			Within += StepFrom(Slice) / (Size - 1);
		}

		for (const float Height : Heights)
		{
			Mean += Height / static_cast<float>(Heights.Num());
			Lowest = FMath::Min(Lowest, Height);
			Highest = FMath::Max(Highest, Height);
		}

		TestEqual(TEXT("The step over the seam against those within"), StepFrom(Size - 1) / Within, 1.0, 0.25);
		TestTrue(FString::Printf(TEXT("The mean height, %.2f"), Mean), Mean > 0.48 && Mean < 0.62);
		TestTrue(FString::Printf(TEXT("From %.2f to %.2f"), Lowest, Highest), Lowest >= 0.0f && Lowest < 0.15f && Highest <= 1.0f && Highest > 0.9f);
	});
}

#endif
