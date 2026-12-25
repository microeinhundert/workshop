#include "Misc/AutomationTest.h"

#include "Light/ImageTiles.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * Which tile of the images' atlas each head shows, and when a tile is drawn or blurred again: what keeps the draws of a
 * frame few.
 */
BEGIN_DEFINE_SPEC(FImageTilesSpec, "Perihelion.ImageTiles", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The image of a head whose rotating gobo stands at an angle, degrees.
 */
static Perihelion::FixtureOptics::FImageVectors GoboAt(const double Degrees)
{
	Perihelion::FFixtureState State;
	State.RotatingGobo = 1;
	State.RotatingGoboAngle = Degrees;
	return Perihelion::FixtureOptics::ImageVectors(Perihelion::FixtureOptics::ImageFor(State, Perihelion::Personalities::Profile));
}

END_DEFINE_SPEC(FImageTilesSpec)

void FImageTilesSpec::Define()
{
	using namespace Perihelion;
	using FixtureOptics::FPoolBlur;

	const FPoolBlur Sharp;
	const FPoolBlur Soft{.Defocus = 0.1f};

	It(TEXT("gives heads with one image and one blur one tile, drawn once"), [this, Sharp]() {
		FImageTiles Tiles;
		const int32 First = Tiles.Take(0, GoboAt(30.0), Sharp);
		TestTrue(TEXT("The first head's tile is drawn"), First != INDEX_NONE && Tiles.Redrawn()[First]);
		Tiles.Settle();

		TestEqual(TEXT("The second head's tile"), Tiles.Take(1, GoboAt(30.0), Sharp), First);
		TestEqual(TEXT("The first head's tile in the next frame"), Tiles.Take(0, GoboAt(30.0), Sharp), First);
		TestEqual(TEXT("Tiles drawn again"), Tiles.Redrawn().CountSetBits(), 0);
		TestEqual(TEXT("Tiles in use"), Tiles.InUse(), 1);
		TestNotEqual(TEXT("A head with another image"), Tiles.Take(2, GoboAt(31.0), Sharp), First);
	});

	It(TEXT("lands two heads' one image as blurred as each is focused, and draws nothing again for a focus pull"), [this, Sharp, Soft]() {
		FImageTiles Tiles;
		const int32 InFocus = Tiles.Take(0, GoboAt(30.0), Sharp);
		const int32 OutOfFocus = Tiles.Take(1, GoboAt(30.0), Soft);
		TestNotEqual(TEXT("The head out of focus takes a tile of its own"), OutOfFocus, InFocus);
		TestTrue(TEXT("Its blur"), Tiles.BlurOf(OutOfFocus) == Soft);
		Tiles.Release(0);
		Tiles.Settle();

		const FPoolBlur Softer{.Defocus = 0.2f};
		TestEqual(TEXT("Pulled further, it keeps its tile"), Tiles.Take(1, GoboAt(30.0), Softer), OutOfFocus);
		TestTrue(TEXT("The tile's blur is set again"), Tiles.Reblurred()[OutOfFocus] && Tiles.BlurOf(OutOfFocus) == Softer);
		TestEqual(TEXT("Tiles drawn again"), Tiles.Redrawn().CountSetBits(), 0);
	});

	It(TEXT("lets heads whose blur no one tells apart share a tile, until one's focus moves on"), [this, Soft]() {
		FImageTiles Tiles;
		const int32 Shared = Tiles.Take(0, GoboAt(30.0), Soft);
		TestEqual(TEXT("A tenth softer"), Tiles.Take(1, GoboAt(30.0), {.Defocus = 0.11f}), Shared);
		TestTrue(TEXT("The first head's blur stands"), Tiles.BlurOf(Shared) == Soft);

		const int32 MovedOn = Tiles.Take(1, GoboAt(30.0), {.Defocus = 0.15f});
		TestNotEqual(TEXT("Half as soft again, it takes a tile of its own"), MovedOn, Shared);
		TestTrue(TEXT("The first head's blur stands still"), Tiles.BlurOf(Shared) == Soft);
		TestNotEqual(TEXT("In focus, it is like none that is not"), Tiles.Take(2, GoboAt(30.0), {}), Shared);
	});

	It(TEXT("draws a turning gobo into the tile its head has, and keeps the images other heads left for as long as there is room"), [this, Sharp]() {
		FImageTiles Tiles;
		const int32 Left = Tiles.Take(0, GoboAt(0.0), Sharp);
		Tiles.Release(0);
		const int32 Turning = Tiles.Take(1, GoboAt(10.0), Sharp);
		TestNotEqual(TEXT("A tile that keeps no image is taken first"), Turning, Left);
		TestEqual(TEXT("Turned on, the head keeps its tile"), Tiles.Take(1, GoboAt(11.0), Sharp), Turning);
		Tiles.Settle();

		TestEqual(TEXT("The first head comes back to its image"), Tiles.Take(0, GoboAt(0.0), Sharp), Left);
		TestEqual(TEXT("Tiles drawn again"), Tiles.Redrawn().CountSetBits(), 0);
	});

	It(TEXT("shows a head an image of a full atlas as the heads that have it land it, and no tile to an image it has no room for"), [this, Sharp, Soft]() {
		FImageTiles Tiles;

		for (int32 Head = 0; Head < FixtureOptics::ImageCount; ++Head)
		{
			Tiles.Take(Head, GoboAt(Head), Sharp);
		}

		TestEqual(TEXT("Every tile in use"), Tiles.InUse(), FixtureOptics::ImageCount);
		const int32 Shared = Tiles.Take(100, GoboAt(3.0), Soft);
		TestTrue(TEXT("It shows the image"), Shared != INDEX_NONE && FMemory::Memcmp(Tiles.VectorsOf(Shared).GetData(), GoboAt(3.0).GetData(), sizeof(FixtureOptics::FImageVectors)) == 0);
		TestTrue(TEXT("The others' blur stands"), Shared != INDEX_NONE && Tiles.BlurOf(Shared) == Sharp);
		TestEqual(TEXT("An image past the last tile"), Tiles.Take(101, GoboAt(200.0), Sharp), static_cast<int32>(INDEX_NONE));
	});
}

#endif
