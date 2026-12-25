#include "Misc/AutomationTest.h"

#include "Crowd/CrowdLayout.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The crowd as its layout lays it on the floor: where people stand, how densely, in what groups, how they look and that
 * a seed always gives the same ones.
 */
BEGIN_DEFINE_SPEC(FCrowdLayoutSpec, "Perihelion.CrowdLayout", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The cast's standing heights the specs lay the crowd for: men and women by turns, as the cast has them.
 */
static constexpr double BodyHeights[] = {1.80, 1.67, 1.80, 1.67, 1.80, 1.67, 1.80, 1.67, 1.80, 1.64, 1.80, 1.67};

/**
 * A millimetre, the tolerance a viewer could see on a placement.
 */
static constexpr double Millimetre = 0.001;

/**
 * The stage's crowd, laid once for all the cases, which only read it.
 */
TArray<Perihelion::CrowdLayout::FPerson> Crowd;

/**
 * How many people stand on a square metre of a rectangle of the floor.
 */
double DensityIn(const double MinimumX, const double MaximumX, const double MinimumZ, const double MaximumZ) const
{
	int32 Count = 0;

	for (const Perihelion::CrowdLayout::FPerson& Person : Crowd)
	{
		Count += Person.Position.X >= MinimumX && Person.Position.X < MaximumX && Person.Position.Z >= MinimumZ && Person.Position.Z < MaximumZ ? 1 : 0;
	}

	return Count / ((MaximumX - MinimumX) * (MaximumZ - MinimumZ));
}

/**
 * A View whose lens stands among people.
 */
struct FNearLens
{
	/**
	 * The View's name.
	 */
	const TCHAR* View;

	/**
	 * Where its lens is across the floor, metres.
	 */
	double X;

	/**
	 * Where it is along the floor.
	 */
	double Z;
};

/**
 * Those Views, by the design sheet: Floor at its two places, In crowd and Front row.
 */
static constexpr FNearLens Lenses[] = {{TEXT("Floor"), 0.0, 34.0}, {TEXT("Floor in acts 4 and 5"), 17.3, 32.0}, {TEXT("In crowd"), 0.0, 27.0}, {TEXT("Front row"), 0.0, 5.76}};

/**
 * Whether two people differ visibly in a colour of their look: by a tenth of a channel as the eye sees it.
 */
static bool IsOtherColour(const Perihelion::CrowdLayout::FPerson& First, const Perihelion::CrowdLayout::FPerson& Second, const EPerihelionCrowdLook Red)
{
	const int32 Index = static_cast<int32>(Red);

	for (int32 Channel = Index; Channel < Index + 3; ++Channel)
	{
		if (FMath::Abs(FMath::Pow(First.Look[Channel], 1.0f / 2.2f) - FMath::Pow(Second.Look[Channel], 1.0f / 2.2f)) > 0.1f)
		{
			return true;
		}
	}

	return false;
}

END_DEFINE_SPEC(FCrowdLayoutSpec)

void FCrowdLayoutSpec::Define()
{
	using namespace Perihelion::CrowdLayout;

	BeforeEach([this]() {
		if (Crowd.IsEmpty())
		{
			Crowd = Lay(2026, BodyHeights);
		}
	});

	Describe(TEXT("The floor"), [this]() {
		It(TEXT("stands the design's 7,198 people"), [this]() {
			TestEqual(TEXT("People"), Crowd.Num(), 7198);
		});

		It(TEXT("keeps everyone between the barrier, the back edge and the side walls, feet on the floor or the rake"), [this]() {
			for (const FPerson& Person : Crowd)
			{
				const FVector& Feet = Person.Position;

				if (FMath::Abs(Feet.X) > HalfWidth || Feet.Z < FrontEdge || Feet.Z > BackEdge || !FMath::IsNearlyEqual(Feet.Y, FMath::Max(0.0, Feet.Z - 49.0) * 0.076, Millimetre))
				{
					AddError(FString::Printf(TEXT("A person stands at %s"), *Feet.ToString()));

					return;
				}
			}
		});

		It(TEXT("leaves the Views' clearings free"), [this]() {
			for (const FPerson& Person : Crowd)
			{
				for (const FClearing& Clearing : Clearings)
				{
					TestFalse(FString::Printf(TEXT("A person at %s in the clearing at %.2f %.2f"), *Person.Position.ToString(), Clearing.X, Clearing.Z), Clearing.Contains(Person.Position.X, Person.Position.Z));
				}
			}

			TestTrue(TEXT("The In crowd lens's place is a clearing"), Clearings[0].Contains(0.0, 27.0));
		});

		It(TEXT("keeps everyone 42 cm from everyone else"), [this]() {
			for (int32 First = 0; First < Crowd.Num(); ++First)
			{
				for (int32 Second = First + 1; Second < Crowd.Num(); ++Second)
				{
					const double Distance = FVector2D::Distance(FVector2D(Crowd[First].Position.X, Crowd[First].Position.Z), FVector2D(Crowd[Second].Position.X, Crowd[Second].Position.Z));

					if (Distance < MinimumSpacing)
					{
						AddError(FString::Printf(TEXT("People %d and %d stand %.3f m apart"), First, Second, Distance));

						return;
					}
				}
			}
		});
	});

	Describe(TEXT("The crowd's structure"), [this]() {
		// The design sheet's densities: at least 2.5 a square metre behind the barrier, at most 1.5 at the back.
		It(TEXT("packs the barrier and thins toward the back"), [this]() {
			const double AtBarrier = DensityIn(-15.0, 15.0, 6.8, 11.0);
			const double Middle = DensityIn(-15.0, 15.0, 30.0, 40.0);
			const double Back = DensityIn(-15.0, 15.0, 60.0, 70.0);
			TestTrue(FString::Printf(TEXT("%.2f a square metre at the barrier, at least 2.5"), AtBarrier), AtBarrier >= 2.5);
			TestTrue(FString::Printf(TEXT("%.2f in the middle, between the barrier's %.2f and the back's %.2f"), Middle, AtBarrier, Back), AtBarrier > Middle && Middle > Back);
			TestTrue(FString::Printf(TEXT("%.2f a square metre at the back, at most 1.5"), Back), Back <= 1.5);
		});

		It(TEXT("stands people more loosely toward the side walls"), [this]() {
			const double Centre = DensityIn(-10.0, 10.0, 20.0, 50.0);
			const double Sides = DensityIn(-30.4, -24.0, 20.0, 50.0) / 2.0 + DensityIn(24.0, 30.4, 20.0, 50.0) / 2.0;
			TestTrue(FString::Printf(TEXT("%.2f a square metre at the sides, under the centre's %.2f"), Sides, Centre), Sides < 0.85 * Centre);
		});

		It(TEXT("brings people in small groups that stand together"), [this]() {
			TMap<int32, TArray<FVector>> Groups;

			for (const FPerson& Person : Crowd)
			{
				Groups.FindOrAdd(Person.Group).Add(Person.Position);
			}

			const double MeanSize = static_cast<double>(Crowd.Num()) / Groups.Num();
			TestTrue(FString::Printf(TEXT("A group of %.2f on average, from 1.8 to 3"), MeanSize), MeanSize >= 1.8 && MeanSize <= 3.0);

			for (const TPair<int32, TArray<FVector>>& Group : Groups)
			{
				for (const FVector& Member : Group.Value)
				{
					if (FVector::Distance(Member, Group.Value[0]) > 2.0)
					{
						AddError(FString::Printf(TEXT("Group %d spreads %.2f m"), Group.Key, FVector::Distance(Member, Group.Value[0])));

						return;
					}
				}
			}
		});

		It(TEXT("turns most people to the stage and some to each other"), [this]() {
			int32 TowardStage = 0;
			int32 TurnedAway = 0;

			TestEqual(TEXT("Straight ahead on the centre line"), FacingStage(0.0, 20.0), 0.0, 0.01);
			TestEqual(TEXT("Toward the audience's left from its right"), FacingStage(28.0, 20.0), 45.0, 0.01);

			for (const FPerson& Person : Crowd)
			{
				const double Away = FMath::Abs(FMath::FindDeltaAngleDegrees(FacingStage(Person.Position.X, Person.Position.Z), Person.Facing));
				TowardStage += Away <= 30.0 ? 1 : 0;
				TurnedAway += Away > 45.0 ? 1 : 0;
			}

			TestTrue(FString::Printf(TEXT("%d of %d within 30 degrees of the stage"), TowardStage, Crowd.Num()), TowardStage >= 0.8 * Crowd.Num());
			TestTrue(FString::Printf(TEXT("%d turned more than 45 degrees away, at least 2%%"), TurnedAway), TurnedAway >= 0.02 * Crowd.Num());
		});
	});

	Describe(TEXT("The people"), [this]() {
		It(TEXT("draws every body of the cast alike often and adult heights about each"), [this]() {
			TStaticArray<int32, UE_ARRAY_COUNT(BodyHeights)> Drawn(InPlace, 0);

			for (const FPerson& Person : Crowd)
			{
				if (Person.Body < 0 || Person.Body >= Drawn.Num() || Person.Height < 1.4 || Person.Height > 2.05 || Person.Build < 0.85 || Person.Build > 1.2)
				{
					AddError(FString::Printf(TEXT("A person of body %d, %.2f m tall, %.2f broad"), Person.Body, Person.Height, Person.Build));

					return;
				}

				++Drawn[Person.Body];
			}

			for (int32 Body = 0; Body < Drawn.Num(); ++Body)
			{
				const int32 Even = Crowd.Num() / Drawn.Num();
				TestTrue(FString::Printf(TEXT("%d of body %d, about %d"), Drawn[Body], Body, Even), FMath::Abs(Drawn[Body] - Even) < Even / 5);
			}
		});

		It(TEXT("stands no one beside their double"), [this]() {
			int32 Doubles = 0;

			for (int32 First = 0; First < Crowd.Num(); ++First)
			{
				for (int32 Second = First + 1; Second < Crowd.Num(); ++Second)
				{
					Doubles += Crowd[First].Body == Crowd[Second].Body && FVector::Distance(Crowd[First].Position, Crowd[Second].Position) < 0.9 ? 1 : 0;
				}
			}

			TestEqual(TEXT("Pairs of one body within 0.9 m"), Doubles, 0);
		});

		// The design sheet's near ring: the people a View's lens sees within 4 m.
		It(TEXT("shows no View two people near its lens who look alike"), [this]() {
			for (const FNearLens& Near : Lenses)
			{
				TArray<const FPerson*> Ring;

				for (const FPerson& Person : Crowd)
				{
					if (FVector::Dist2D(FVector(Person.Position.X, Person.Position.Z, 0.0), FVector(Near.X, Near.Z, 0.0)) < 4.0)
					{
						Ring.Add(&Person);
					}
				}

				for (int32 First = 0; First < Ring.Num(); ++First)
				{
					for (int32 Second = First + 1; Second < Ring.Num(); ++Second)
					{
						const FPerson& A = *Ring[First];
						const FPerson& B = *Ring[Second];

						if (A.Body == B.Body && FVector::Distance(A.Position, B.Position) < 4.0 && !IsOtherColour(A, B, EPerihelionCrowdLook::TopRed) && !IsOtherColour(A, B, EPerihelionCrowdLook::HairRed))
						{
							AddError(FString::Printf(TEXT("Two of body %d in the same top and hair stand %.2f m apart near the lens of %s"), A.Body, FVector::Distance(A.Position, B.Position), Near.View));
						}
					}
				}
			}
		});

		It(TEXT("leaves an arm's length round the lens in the crowd"), [this]() {
			for (const FPerson& Person : Crowd)
			{
				const double Away = FVector2D::Distance(FVector2D(Person.Position.X, Person.Position.Z), FVector2D(0.0, 27.0));

				if (Away < 0.95 - Millimetre)
				{
					AddError(FString::Printf(TEXT("A person stands %.2f m from the In crowd lens"), Away));
				}
			}
		});

		It(TEXT("puts a phone in about a fifth of the hands, its screen dark until raised"), [this]() {
			int32 Phones = 0;

			for (const FPerson& Person : Crowd)
			{
				Phones += Person.bHoldsPhone ? 1 : 0;
				TestEqual(TEXT("A screen's level at rest"), Person.Look[static_cast<int32>(EPerihelionCrowdLook::ScreenLevel)], 0.0f);
			}

			TestTrue(FString::Printf(TEXT("%d phones"), Phones), Phones > 0.15 * Crowd.Num() && Phones < 0.28 * Crowd.Num());
		});

		It(TEXT("dresses the crowd mostly dark and muted, with few saturated tops"), [this]() {
			int32 Dark = 0;
			int32 Saturated = 0;

			for (const FPerson& Person : Crowd)
			{
				const FLinearColor Top(Person.Look[static_cast<int32>(EPerihelionCrowdLook::TopRed)], Person.Look[static_cast<int32>(EPerihelionCrowdLook::TopGreen)], Person.Look[static_cast<int32>(EPerihelionCrowdLook::TopBlue)]);
				// Judged as the eye sees it, in sRGB: dark below a quarter of white, vivid where saturated and bright
				// enough to read as a colour.
				const FColor Encoded = Top.ToFColorSRGB();
				const FLinearColor Hsv = FLinearColor(Encoded.R / 255.0f, Encoded.G / 255.0f, Encoded.B / 255.0f).LinearRGBToHSV();
				Dark += Hsv.B < 0.25f ? 1 : 0;
				Saturated += Hsv.G > 0.65f && Hsv.B > 0.35f ? 1 : 0;
			}

			// The design sheet's shares: at least two fifths dark, between a twentieth and a tenth vivid.
			TestTrue(FString::Printf(TEXT("%d dark tops, at least 40%%"), Dark), Dark >= 0.4 * Crowd.Num());
			TestTrue(FString::Printf(TEXT("%d saturated tops, from 5%% to 10%%"), Saturated), Saturated >= 0.05 * Crowd.Num() && Saturated <= 0.1 * Crowd.Num());
		});

		It(TEXT("gives everyone a real person's skin, from the measured darkest to the fairest, red over green over blue"), [this]() {
			for (const FPerson& Person : Crowd)
			{
				const float Red = Person.Look[static_cast<int32>(EPerihelionCrowdLook::SkinRed)];
				const float Green = Person.Look[static_cast<int32>(EPerihelionCrowdLook::SkinGreen)];
				const float Blue = Person.Look[static_cast<int32>(EPerihelionCrowdLook::SkinBlue)];
				const bool bIsInRange = Red >= Albedo::DarkestSkin.R - 1e-4f && Red <= Albedo::LightestSkin.R + 1e-4f && Green >= Albedo::DarkestSkin.G - 1e-4f && Green <= Albedo::LightestSkin.G + 1e-4f && Blue >= Albedo::DarkestSkin.B - 1e-4f &&
										Blue <= Albedo::LightestSkin.B + 1e-4f;

				if (!bIsInRange || Red <= Green || Green <= Blue)
				{
					AddError(FString::Printf(TEXT("A skin of %.3f, %.3f, %.3f"), Red, Green, Blue));

					return;
				}
			}
		});

		It(TEXT("dresses everyone in real fabrics and hair: none brighter than white cotton, none a pure primary"), [this]() {
			for (const FPerson& Person : Crowd)
			{
				for (const EPerihelionCrowdLook First : {EPerihelionCrowdLook::HairRed, EPerihelionCrowdLook::TopRed, EPerihelionCrowdLook::BottomRed})
				{
					const int32 Index = static_cast<int32>(First);
					const float Strongest = FMath::Max3(Person.Look[Index], Person.Look[Index + 1], Person.Look[Index + 2]);
					const float Weakest = FMath::Min3(Person.Look[Index], Person.Look[Index + 1], Person.Look[Index + 2]);

					if (Strongest > Albedo::ClothMaximum || Weakest < Albedo::MinimumChroma * Strongest)
					{
						AddError(FString::Printf(TEXT("A look %d of %.3f, %.3f, %.3f"), Index, Person.Look[Index], Person.Look[Index + 1], Person.Look[Index + 2]));

						return;
					}
				}
			}
		});
	});

	Describe(TEXT("The seed"), [this]() {
		It(TEXT("lays the same crowd for the same seed and another for another"), [this]() {
			const TArray<FPerson> Again = Lay(2026, BodyHeights);
			const TArray<FPerson> Other = Lay(2027, BodyHeights);
			bool bIsSame = Again.Num() == Crowd.Num();

			for (int32 Index = 0; bIsSame && Index < Crowd.Num(); ++Index)
			{
				bIsSame = Again[Index].Position == Crowd[Index].Position && Again[Index].Facing == Crowd[Index].Facing && Again[Index].Height == Crowd[Index].Height && Again[Index].Look == Crowd[Index].Look;
			}

			TestTrue(TEXT("The same seed's crowd"), bIsSame);
			TestNotEqual(TEXT("Another seed's first person"), Other[0].Position, Crowd[0].Position);
		});
	});
}

#endif
