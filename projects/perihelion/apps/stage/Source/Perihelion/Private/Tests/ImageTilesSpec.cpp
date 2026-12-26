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

/**
 * The tile a head shows in the frame it asks for a gobo at an angle, blurred so.
 */
static int32 TileFor(Perihelion::FImageTiles& Tiles, const int32 Head, const double Degrees, const Perihelion::FixtureOptics::FPoolBlur& Blur)
{
	Tiles.Ask(Head, GoboAt(Degrees), Blur);
	Tiles.Share();
	return Tiles.TileOf(Head);
}

/**
 * Whether a tile holds the gobo at an angle.
 */
static bool IsGoboAt(const Perihelion::FImageTiles& Tiles, const int32 Tile, const double Degrees)
{
	return Tile != INDEX_NONE && FMemory::Memcmp(Tiles.VectorsOf(Tile).GetData(), GoboAt(Degrees).GetData(), sizeof(Perihelion::FixtureOptics::FImageVectors)) == 0;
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
		const int32 First = TileFor(Tiles, 0, 30.0, Sharp);
		TestTrue(TEXT("The first head's tile is drawn"), First != INDEX_NONE && Tiles.Redrawn()[First]);
		Tiles.Settle();

		TestEqual(TEXT("The second head's tile"), TileFor(Tiles, 1, 30.0, Sharp), First);
		TestEqual(TEXT("The first head's tile in the next frame"), TileFor(Tiles, 0, 30.0, Sharp), First);
		TestEqual(TEXT("Tiles drawn again"), Tiles.Redrawn().CountSetBits(), 0);
		TestEqual(TEXT("Tiles in use"), Tiles.InUse(), 1);
		TestNotEqual(TEXT("A head with another image"), TileFor(Tiles, 2, 31.0, Sharp), First);
	});

	It(TEXT("lands two heads' one image as blurred as each is focused, and draws nothing again for a focus pull"), [this, Sharp, Soft]() {
		FImageTiles Tiles;
		const int32 InFocus = TileFor(Tiles, 0, 30.0, Sharp);
		const int32 OutOfFocus = TileFor(Tiles, 1, 30.0, Soft);
		TestNotEqual(TEXT("The head out of focus takes a tile of its own"), OutOfFocus, InFocus);
		TestTrue(TEXT("Its blur"), Tiles.BlurOf(OutOfFocus) == Soft);
		Tiles.Release(0);
		Tiles.Settle();

		const FPoolBlur Softer{.Defocus = 0.2f};
		TestEqual(TEXT("Pulled further, it keeps its tile"), TileFor(Tiles, 1, 30.0, Softer), OutOfFocus);
		TestTrue(TEXT("The tile's blur is set again"), Tiles.Reblurred()[OutOfFocus] && Tiles.BlurOf(OutOfFocus) == Softer);
		TestEqual(TEXT("Tiles drawn again"), Tiles.Redrawn().CountSetBits(), 0);
	});

	It(TEXT("lets heads whose blur no one tells apart share a tile, until one's focus moves on"), [this, Soft]() {
		FImageTiles Tiles;
		const int32 Shared = TileFor(Tiles, 0, 30.0, Soft);
		TestEqual(TEXT("A tenth softer"), TileFor(Tiles, 1, 30.0, {.Defocus = 0.11f}), Shared);
		TestTrue(TEXT("The first head's blur stands"), Tiles.BlurOf(Shared) == Soft);

		const int32 MovedOn = TileFor(Tiles, 1, 30.0, {.Defocus = 0.15f});
		TestNotEqual(TEXT("Half as soft again, it takes a tile of its own"), MovedOn, Shared);
		TestTrue(TEXT("The first head's blur stands still"), Tiles.BlurOf(Shared) == Soft);
		TestNotEqual(TEXT("In focus, it is like none that is not"), TileFor(Tiles, 2, 30.0, {}), Shared);
	});

	It(TEXT("draws a turning gobo into the tile its head has, and keeps the images other heads left for as long as there is room"), [this, Sharp]() {
		FImageTiles Tiles;
		const int32 Left = TileFor(Tiles, 0, 0.0, Sharp);
		Tiles.Release(0);
		const int32 Turning = TileFor(Tiles, 1, 10.0, Sharp);
		TestNotEqual(TEXT("A tile that keeps no image is taken first"), Turning, Left);
		TestEqual(TEXT("Turned on, the head keeps its tile"), TileFor(Tiles, 1, 11.0, Sharp), Turning);
		Tiles.Settle();

		TestEqual(TEXT("The first head comes back to its image"), TileFor(Tiles, 0, 0.0, Sharp), Left);
		TestEqual(TEXT("Tiles drawn again"), Tiles.Redrawn().CountSetBits(), 0);
	});

	It(TEXT("shows a head an image of a full atlas as the heads that have it land it, and counts the head whose image it has no room for"), [this, Sharp, Soft]() {
		FImageTiles Tiles;

		for (int32 Head = 0; Head < FixtureOptics::ImageCount; ++Head)
		{
			Tiles.Ask(Head, GoboAt(Head), Sharp);
		}

		Tiles.Share();
		TestEqual(TEXT("Every tile in use"), Tiles.InUse(), FixtureOptics::ImageCount);
		const int32 Shared = TileFor(Tiles, 100, 3.0, Soft);
		TestTrue(TEXT("It shows the image"), IsGoboAt(Tiles, Shared, 3.0));
		TestTrue(TEXT("The others' blur stands"), Shared != INDEX_NONE && Tiles.BlurOf(Shared) == Sharp);
		TestEqual(TEXT("Heads without a tile"), Tiles.Without(), 0);
		TestEqual(TEXT("An image past the last tile"), TileFor(Tiles, 101, 200.0, Sharp), static_cast<int32>(INDEX_NONE));
		TestEqual(TEXT("Heads without one now"), Tiles.Without(), 1);
	});

	It(TEXT("gives a head that went without the next tile another lets go, though it asks for nothing new"), [this, Sharp]() {
		FImageTiles Tiles;

		for (int32 Head = 0; Head <= FixtureOptics::ImageCount; ++Head)
		{
			Tiles.Ask(Head, GoboAt(Head), Sharp);
		}

		Tiles.Share();
		TestEqual(TEXT("The last head's tile"), Tiles.TileOf(FixtureOptics::ImageCount), static_cast<int32>(INDEX_NONE));

		Tiles.Release(5);
		Tiles.Share();
		TestTrue(TEXT("It shows its image"), IsGoboAt(Tiles, Tiles.TileOf(FixtureOptics::ImageCount), FixtureOptics::ImageCount));
		TestEqual(TEXT("Heads without a tile"), Tiles.Without(), 0);
		TestEqual(TEXT("The head that let go"), Tiles.TileOf(5), static_cast<int32>(INDEX_NONE));
	});

	It(TEXT("gives every image a tile before the other blurs of one, which then land as the nearest"), [this]() {
		FImageTiles Tiles;

		/**
		 * The blur of a head, each softer than the head's before by more than one tells apart.
		 */
		const auto BlurOf = [](const int32 Head) {
			return FPoolBlur{.Defocus = 0.004f * FMath::Pow(1.3f, static_cast<float>(Head))};
		};

		for (int32 Head = 0; Head < FixtureOptics::ImageCount; ++Head)
		{
			Tiles.Ask(Head, GoboAt(30.0), BlurOf(Head));
		}

		Tiles.Share();
		TestEqual(TEXT("A tile for each blur"), Tiles.InUse(), FixtureOptics::ImageCount);

		TestTrue(TEXT("The other image is shown"), IsGoboAt(Tiles, TileFor(Tiles, 200, 60.0, {}), 60.0));
		constexpr int32 Softest = FixtureOptics::ImageCount - 1;
		const int32 Nearest = Tiles.TileOf(Softest);
		TestTrue(TEXT("The softest head keeps its image"), IsGoboAt(Tiles, Nearest, 30.0));
		TestTrue(TEXT("As the next softest has it"), Nearest != INDEX_NONE && Tiles.BlurOf(Nearest) == BlurOf(Softest - 1));
		TestEqual(TEXT("Heads without a tile"), Tiles.Without(), 0);
	});
}

#endif
