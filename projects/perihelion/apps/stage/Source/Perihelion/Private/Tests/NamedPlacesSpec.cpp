#include "Misc/AutomationTest.h"

#include "Stage/NamedPlaces.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Which strobes and which tubes of the pixel lines an entry of a command names. The
 * strobes hang in 8 rows of 7, the first at the stage; each of the 7 lines has 87 tubes.
 */
BEGIN_DEFINE_SPEC(FNamedPlacesSpec, "Perihelion.NamedPlaces", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FNamedPlacesSpec)

void FNamedPlacesSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The strobes an entry names"), [this]() {
		It(TEXT("are the whole field where it gives nothing"), [this]() {
			TestEqual(TEXT("The strobes"), NamedPlaces::StrobesOf({}).Num(), 56);
		});

		It(TEXT("are one by its index, a row, a column, or the one where they cross"), [this]() {
			FPerihelionStrobe Entry;
			Entry.Index = 55;
			TestEqual(TEXT("The last strobe"), NamedPlaces::StrobesOf(Entry), TArray<int32>{55});

			Entry.Index.Reset();
			Entry.Row = 1;
			TestEqual(TEXT("The second row"), NamedPlaces::StrobesOf(Entry), TArray<int32>{7, 8, 9, 10, 11, 12, 13});

			Entry.Column = 6;
			TestEqual(TEXT("The second row's last"), NamedPlaces::StrobesOf(Entry), TArray<int32>{13});

			Entry.Row.Reset();
			TestEqual(TEXT("The last column"), NamedPlaces::StrobesOf(Entry), TArray<int32>{6, 13, 20, 27, 34, 41, 48, 55});
		});
	});

	Describe(TEXT("The tubes an entry names"), [this]() {
		It(TEXT("are every line's where it gives nothing, and one line's where it gives the line"), [this]() {
			FPerihelionPixelLine Entry;
			TestEqual(TEXT("Every line's"), NamedPlaces::TubesOf(Entry).Num(), 609);

			Entry.Line = 2;
			const TArray<int32> Tubes = NamedPlaces::TubesOf(Entry);

			if (TestEqual(TEXT("The third line's"), Tubes.Num(), 87))
			{
				TestEqual(TEXT("Its first"), Tubes[0], 174);
				TestEqual(TEXT("Its last"), Tubes.Last(), 260);
			}
		});

		It(TEXT("are those with their middle in the stretch it gives, both ends included"), [this]() {
			FPerihelionPixelLine Entry;
			Entry.Line = 0;
			Entry.From = 10.5;
			Entry.To = 12.5;
			TestEqual(TEXT("From a middle to a middle"), NamedPlaces::TubesOf(Entry), TArray<int32>{10, 11, 12});

			Entry.From = 10.6;
			Entry.To = 11.4;
			TestEqual(TEXT("Between two middles"), NamedPlaces::TubesOf(Entry), TArray<int32>());

			Entry.From = 86.0;
			Entry.To.Reset();
			TestEqual(TEXT("To the line's end"), NamedPlaces::TubesOf(Entry), TArray<int32>{86});
		});
	});
}

#endif
