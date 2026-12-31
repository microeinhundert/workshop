#include "Misc/AutomationTest.h"

#include "Backdrop.h"
#include "PropsLayout.h"
#include "Score/Opening.h"
#include "Score/OpeningPanels.h"
#include "Screens/OpeningPictures.h"
#include "Screens/ScreenPanels.h"
#include "Screens/ScreenPictures.h"
#include "Screens/WallNames.h"
#include "Tests/ShownOnPanel.h"
#include "VenueLayout.h"
#include "Views.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace
{
	using namespace Perihelion;

	/**
	 * What the screens' pictures follow from, with a name.
	 */
	FScreenState With(const TCHAR* const Artist)
	{
		const std::atomic<bool> bIsGivenUp = false;
		FScreenState Screens;
		Screens.OpeningName = WallNames::NameOf(Artist, WallNames::FNameTypefaces(), bIsGivenUp);

		return Screens;
	}

	/**
	 * The screens' pictures at a beat, with a name.
	 */
	FScreenDrawing DrawingWith(const FScreenState& Named, const double Beat)
	{
		FShowFrame Frame = Opening::RigFrom(Opening::StateAt(Beat * 60.0 / Score::Tempo));
		Frame.Show.Screens.OpeningName = Named.OpeningName;

		return ScreenPictures::DrawingOf(Frame);
	}

	/**
	 * The layer of the name on the LED wall at a beat; none where it does not show.
	 */
	TOptional<FScreenLayer> NameAt(const FScreenState& Named, const double Beat)
	{
		for (const OpeningPictures::FPicture& Picture : OpeningPictures::PicturesAt(Named, Beat))
		{
			for (const FScreenLayer& Layer : Picture.Layers)
			{
				if (Layer.Drawing)
				{
					return Layer;
				}
			}
		}

		return {};
	}

	/**
	 * How many pieces a name falls into on the LED wall, drawn alone and at the wall's own pixels, of which those
	 * count that have more than a share of its letters' light. Pixels that meet at a corner alone are one piece.
	 */
	int32 PiecesOf(const FScreenState& Named, const double Beat, const double Share)
	{
		FScreenDrawing Drawing = DrawingWith(Named, Beat);

		for (FScreenUseDrawing& Use : Drawing.Uses)
		{
			Use.Layers.RemoveAll([](const FScreenLayerDrawing& Layer) {
				return !Layer.Drawing;
			});
		}

		const FIntPoint Pixels(FMath::RoundToInt32(Backdrop::WallWidth * ScreenAtlasLayout::ScreenAtlasTexelsPerMetre), FMath::RoundToInt32(Backdrop::WallHeight * ScreenAtlasLayout::ScreenAtlasTexelsPerMetre));
		TArray<float> Light;
		Light.SetNumUninitialized(Pixels.X * Pixels.Y);

		for (int32 Pixel = 0; Pixel < Light.Num(); ++Pixel)
		{
			const int32 Row = Pixel / Pixels.X;
			const FVector2D Within(2.0 * (Pixel % Pixels.X + 0.5) / Pixels.X - 1.0, 1.0 - 2.0 * (Row + 0.5) / Pixels.Y);
			Light[Pixel] = ShownOnPanel::At(Drawing, 0, Within).GetLuminance();
		}

		const float Lit = static_cast<float>(Share) * FMath::Max(Light);
		int32 Pieces = 0;

		for (int32 First = 0; First < Light.Num(); ++First)
		{
			if (Light[First] <= Lit)
			{
				continue;
			}

			++Pieces;
			TArray<int32> Open = {First};
			Light[First] = 0.0f;

			while (!Open.IsEmpty())
			{
				const int32 Pixel = Open.Pop();

				for (int32 Beside = 0; Beside < 9; ++Beside)
				{
					const FIntPoint Place(Pixel % Pixels.X + Beside % 3 - 1, Pixel / Pixels.X + Beside / 3 - 1);
					const int32 Other = Place.Y * Pixels.X + Place.X;

					if (Place.X >= 0 && Place.X < Pixels.X && Place.Y >= 0 && Place.Y < Pixels.Y && Light[Other] > Lit)
					{
						Light[Other] = 0.0f;
						Open.Add(Other);
					}
				}
			}
		}

		return Pieces;
	}

	/**
	 * The mean light of a panel over a stretch of its height, from -1 at its foot to 1 at its head.
	 */
	double MeanBetween(const FScreenDrawing& Drawing, const int32 Panel, const double From, const double To)
	{
		double Sum = 0.0;

		for (int32 Place = 0; Place < 15 * 7; ++Place)
		{
			const int32 Row = Place / 7;
			const FVector2D Within((Place % 7 - 3) / 3.5, FMath::Lerp(From, To, Row / 14.0));
			Sum += ShownOnPanel::At(Drawing, Panel, Within).GetLuminance();
		}

		return Sum / (15.0 * 7.0);
	}
}

/**
 * The opening's fifth shot, the name (`projects/perihelion/docs/design-sheet/opening-name.md`): the
 * name before the ring, the blades that it strikes and the fire that climbs in them.
 */
BEGIN_DEFINE_SPEC(FOpeningNameSpec, "Perihelion.OpeningName", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FOpeningNameSpec)

void FOpeningNameSpec::Define()
{
	It(TEXT("strikes whole and in its place, stands within a second and grows by less than a twentieth"), [this]() {
		const FScreenState Ada = With(TEXT("Ada"));
		TestFalse(TEXT("There before its beat"), NameAt(Ada, Opening::NameBeat - 0.05).IsSet());
		TestFalse(TEXT("There in the dark before the hit"), NameAt(Ada, Opening::BlackBeat).IsSet());
		double Scale = 0.0;

		for (int32 Step = 1; Step < 73; ++Step)
		{
			const double Beat = Opening::NameBeat + 0.2 * Step;
			const TOptional<FScreenLayer> Name = NameAt(Ada, Beat);

			if (!TestTrue(FString::Printf(TEXT("Beat %.1f: it stands"), Beat), Name.IsSet()))
			{
				return;
			}

			TestTrue(FString::Printf(TEXT("Beat %.1f: no letter apart from the others, about the wall's middle"), Beat), Name->DrawingLook.Elements.IsEmpty() && Name->Place.Position == FVector2D::ZeroVector);
			TestTrue(FString::Printf(TEXT("Beat %.1f: it grows, to %.4f"), Beat, Name->Place.Scale), Name->Place.Scale > Scale && Name->Place.Scale < 1.05);
			Scale = Name->Place.Scale;

			if (Step > 10)
			{
				TestEqual(FString::Printf(TEXT("Beat %.1f: its level"), Beat), Name->Level, 0.2, 0.01);
			}
		}
	});

	It(TEXT("stands light before the ring, on the LED wall and inside it, whatever its length"), [this]() {
		for (const TCHAR* const Artist : {TEXT("Ada"), TEXT("Vyrmathrax"), TEXT("The Extraordinarily Long Travelling Orchestra of Upper Bavaria and Its Many Friends")})
		{
			const FScreenState Named = With(Artist);
			const double Grown = NameAt(Named, Opening::BlackBeat - 0.1)->Place.Scale;
			const FVector2D Half = Named.OpeningName->Half;
			TestTrue(FString::Printf(TEXT("\"%s\" stays on the wall as it grows"), Artist), Grown * Half.X < 0.99 * WallNames::WallHalfWidth && Grown * Half.Y < 0.6);

			const FScreenDrawing Drawing = DrawingWith(Named, 43.0);
			double Lightest = 0.0;
			int32 Dark = 0;
			constexpr int32 Across = 160;
			constexpr int32 Up = 40;

			for (int32 Place = 0; Place < Across * Up; ++Place)
			{
				const int32 Row = Place / Across;
				const FVector2D Within(Half.X / WallNames::WallHalfWidth * (2.0 * (Place % Across) / (Across - 1) - 1.0), Half.Y * (2.0 * Row / (Up - 1) - 1.0));
				const double Light = ShownOnPanel::At(Drawing, 0, Within).GetLuminance();
				Lightest = FMath::Max(Lightest, Light);
				Dark += Light < 0.06 ? 1 : 0;
			}

			// The ring's rim shows between small letters, and is a little lighter than they are.
			TestTrue(FString::Printf(TEXT("\"%s\" gives %.2f"), Artist, Lightest), Lightest > 0.16 && Lightest < 0.3);
			TestTrue(FString::Printf(TEXT("\"%s\": %d of %d places between its letters are dark"), Artist, Dark, Across * Up), Dark > Across * Up / 5);
		}
	});

	It(TEXT("keeps every letter apart from the next on the wall's own pixels, whatever its length"), [this]() {
		const FString Longest = FString(TEXT("Travatar Yvyra Lyra Xaxa Ataraxea Avatara Vyrmathrax Altavyra Tyra Kakava Rax Atlatl Wawa Vaya Taxa Yaya Avarax Lava")).Left(WallNames::Longest);

		for (const FString& Artist : {FString(TEXT("Vyrmathrax")), FString(TEXT("Altavyra")), FString(TEXT("Атлатл Аута")), Longest})
		{
			// Between small letters the gap is little more than a pixel, which then is partly theirs.
			const double Share = Artist == Longest ? 0.6 : 0.2;
			TestEqual(FString::Printf(TEXT("\"%s\": pieces"), *Artist), PiecesOf(With(*Artist), 54.0, Share), Artist.Replace(TEXT(" "), TEXT("")).Len());
		}
	});

	It(TEXT("stands over the performer's head from every View that looks at the wall, whatever its length"), [this]() {
		// From the point between his ears to the top of his hair and his headphones, metres.
		constexpr double Crown = 0.2;
		const FVector Head = PropsLayout::PerformerHead() + FVector(0.0, Crown, 0.0);
		const VenueLayout::FPanel Wall = VenueLayout::LedWall();

		for (const FString& Artist : {FString(TEXT("The Extraordinarily Long Travelling Orchestra of Upper Bavaria and Its Many Friends")), FString::ChrN(WallNames::Longest, TEXT('W')), FString::ChrN(WallNames::Longest, TEXT('\u0416'))})
		{
			const FScreenState Named = With(*Artist);
			const double Foot = Wall.Centre.Y - 0.5 * Wall.Height * NameAt(Named, Opening::BlackBeat - 0.1)->Place.Scale * Named.OpeningName->Half.Y;

			for (const EPerihelionView View : {EPerihelionView::Floor, EPerihelionView::InCrowd, EPerihelionView::Crane})
			{
				const FVector Eye = Views::At(View, 0, 0.0, 1.0, 0.0, 0.0).Position;
				const double Hidden = FMath::Lerp(Eye.Y, Head.Y, (Eye.Z - Wall.Centre.Z) / (Eye.Z - Head.Z));
				TestTrue(FString::Printf(TEXT("\"%s\" from View %d: its foot at %.2f m, hidden up to %.2f m"), *Artist.Left(12), static_cast<int32>(View), Foot, Hidden), Foot > Hidden + 0.1);
			}
		}
	});

	It(TEXT("strikes a blade down the middle of every other screen, .16 of a beat later a rank"), [this]() {
		const TConstArrayView<FScreenPanel> Panels = ScreenPanels::All();
		TArray<int32> Shown;

		for (const OpeningPictures::FPicture& Picture : OpeningPictures::PicturesAt({}, 41.5))
		{
			Shown.Append(Picture.Panels);

			for (const int32 Panel : Picture.Panels)
			{
				const double Rank = Opening::RankOf(Panels[Panel]);

				if (Rank == 0.0)
				{
					continue;
				}

				const double Struck = Opening::NameBeat + 0.16 * Rank;
				const FVector2D Aside = Panels[Panel].Group == EPerihelionScreenSurfaces::Wings ? FVector2D(0.8, 0.0) : FVector2D(0.0, 0.8);
				TestEqual(FString::Printf(TEXT("Panel %d is dark before its blade"), Panel), ShownOnPanel::At(ShownOnPanel::DrawingAt(Struck - 0.02), Panel, FVector2D::ZeroVector).GetLuminance(), 0.0f, 1e-4f);
				const FScreenDrawing After = ShownOnPanel::DrawingAt(Struck + 0.6);
				const double Middle = ShownOnPanel::At(After, Panel, FVector2D::ZeroVector).GetLuminance();
				const double Beside = ShownOnPanel::At(After, Panel, Aside).GetLuminance();
				TestTrue(FString::Printf(TEXT("Panel %d gives %.3f in its middle and %.3f beside it"), Panel, Middle, Beside), Middle > 0.1 && Beside < 0.4 * Middle);
			}
		}

		Shown.Sort();
		TestEqual(TEXT("Panels with a picture"), Shown.Num(), ScreenPanels::Count);

		for (int32 Panel = 0; Panel < Shown.Num(); ++Panel)
		{
			TestEqual(TEXT("Each once"), Shown[Panel], Panel);
		}
	});

	It(TEXT("lets fire climb in the wings from their feet until it fills them"), [this]() {
		// The third wing from the wall on the left.
		constexpr int32 Wing = 3;
		const FScreenDrawing Climbing = ShownOnPanel::DrawingAt(49.0);
		const FScreenDrawing Full = ShownOnPanel::DrawingAt(54.2);
		const double Foot = MeanBetween(Climbing, Wing, -1.0, -0.6);
		const double Head = MeanBetween(Climbing, Wing, 0.6, 1.0);
		TestTrue(FString::Printf(TEXT("Climbing: %.3f at the foot, %.3f at the head"), Foot, Head), Foot > 2.0 * Head);
		TestTrue(FString::Printf(TEXT("Full: %.3f at the head"), MeanBetween(Full, Wing, 0.6, 1.0)), MeanBetween(Full, Wing, 0.6, 1.0) > Foot);
	});
}

#endif
