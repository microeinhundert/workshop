#include "Misc/AutomationTest.h"
#include "UObject/Class.h"

#include "PerihelionScreenEffectKind.h"
#include "Screens/ScreenMoment.h"
#include "Stage/ScreenEffects.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The shaders' text of what the effects do.
 */
namespace Perihelion::ScreenEffectsText
{
	using namespace ScreenText;

// The numbers of the text are HLSL's floats, which C++ reads as doubles.
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wimplicit-float-conversion"
#include "StageLayer.ush"
#include "StageScreenEffects.ush"
#pragma clang diagnostic pop
}

/**
 * What each kind of effect costs a layer by its row, against what the shaders' own text does for it.
 */
BEGIN_DEFINE_SPEC(FScreenEffectsSpec, "Perihelion.ScreenEffects", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * How an effect moves the places of the picture, looked at all over it.
 */
struct FMoving
{
	/**
	 * How many times as wide it makes a texel at each place, the least first.
	 */
	TArray<double> Stretches;

	/**
	 * The share of the places it moves at all.
	 */
	double MovedShare = 0.0;

	/**
	 * How many times as wide it makes a texel at most, at such a share of the places.
	 */
	double AtShare(const double Share) const
	{
		return Stretches[FMath::Min(FMath::FloorToInt32(Share * Stretches.Num()), Stretches.Num() - 1)];
	}
};

/**
 * A layer with an effect as the shaders are handed it, as the effect's cycle starts.
 */
static Perihelion::FScreenLayerDrawing Drawn(const Perihelion::FScreenEffect& Effect)
{
	Perihelion::FScreenLayer Layer;
	Layer.Palette = {FLinearColor::White};
	Layer.Effects = {Effect};

	return Perihelion::ScreenMoment::LayerAt(Layer, 0.0);
}

/**
 * How an effect moves the places of the picture.
 */
static FMoving MovingOf(const Perihelion::FScreenEffect& Effect)
{
	using namespace Perihelion;

	constexpr int32 PlacesUp = 120;
	constexpr double Step = 0.002;
	const FScreenLayerDrawing Layer = Drawn(Effect);
	FMoving Moving;
	int32 Moved = 0;

	/**
	 * The place the effect asks for in place of another.
	 */
	const auto Asked = [&Layer](const double Across, const double Up) {
		const ScreenText::float2 Place = ScreenEffectsText::StageMoved(ScreenText::float2(Across, Up), Layer.Effects[0], 0.0f);

		return FVector2D(Place.x, Place.y);
	};

	for (int32 Row = 0; Row < PlacesUp; ++Row)
	{
		for (int32 Column = 0; Column < 2 * PlacesUp; ++Column)
		{
			const FVector2D Place(2.0 * (Column + 0.5) / PlacesUp - 2.0, 2.0 * (Row + 0.5) / PlacesUp - 1.0);
			const FVector2D Here = Asked(Place.X, Place.Y);
			Moved += Here.Equals(Place, 1e-5) ? 0 : 1;
			Moving.Stretches.Add(FMath::Max((Asked(Place.X + Step, Place.Y) - Here).Size(), (Asked(Place.X, Place.Y + Step) - Here).Size()) / Step);
		}
	}

	Moving.Stretches.Sort();
	Moving.MovedShare = static_cast<double>(Moved) / Moving.Stretches.Num();

	return Moving;
}

/**
 * Runs a test for each kind, with its name and its row.
 */
static void ForEachKind(const TFunctionRef<void(const FString&, const Perihelion::FScreenEffectKind&)>& Test)
{
	for (int32 Kind = 0; Kind < static_cast<int32>(Perihelion::EScreenEffect::Count); ++Kind)
	{
		Test(StaticEnum<EPerihelionScreenEffectKind>()->GetNameStringByValue(Kind), Perihelion::FScreenEffectKind::Of(static_cast<Perihelion::EScreenEffect>(Kind)));
	}
}

END_DEFINE_SPEC(FScreenEffectsSpec)

void FScreenEffectsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("cost a layer as often as the shaders ask for it"), [this]() {
		ForEachKind([this](const FString& Name, const FScreenEffectKind& Kind) {
			FScreenEffect Effect = Kind.Plain;
			Effect.Count = 5;
			const FScreenLayerDrawing Layer = Drawn(Effect);
			TestEqual(Name + TEXT(": the parts of its colours"), Kind.Cost.Parts, ScreenEffectsText::StageLayerAsks(Layer).Count);
			TestEqual(Name + TEXT(": the places it is asked for at"), Kind.Cost.Places, ScreenEffectsText::StageIsPosterised(Layer) ? 3 : 1);
			TestEqual(Name + TEXT(": its pictures"), Kind.Cost.bRepeats ? Effect.Count : 1, ScreenEffectsText::StageLayerEchoes(Layer).Count);
		});
	});

	It(TEXT("stretch a drawing as far as the shaders move its places apart"), [this]() {
		ForEachKind([this](const FString& Name, const FScreenEffectKind& Kind) {
			for (const double Share : {0.1, 0.25, 0.5})
			{
				FScreenEffect Effect = Kind.Plain;
				Effect.Amount = Kind.Fields.Amount ? Share * Kind.Fields.Amount->Highest : Effect.Amount;
				const FMoving Moving = MovingOf(Effect);
				const double Stretch = Kind.Cost.Stretch ? Kind.Cost.Stretch(Effect) : 1.0;
				const double Usual = Moving.AtShare(0.95);
				const double Furthest = Moving.AtShare(1.0);
				const FString What = FString::Printf(TEXT("%s of an amount of %.2f, %.3f by its row and %.3f at 19 of 20 places, %.3f at most: "), *Name, Effect.Amount, Stretch, Usual, Furthest);
				TestTrue(What + TEXT("its row has at least the usual"), Usual <= 1.02 * Stretch);
				TestTrue(What + TEXT("and no more than there is"), !Kind.Cost.Stretch || (Stretch > 1.0 && Furthest >= 0.85 * Stretch));
				TestEqual(What + TEXT("whether it shows blocks"), Kind.Cost.bShowsBlocks, Moving.AtShare(0.5) <= 0.0);
			}
		});
	});

	It(TEXT("suit a mask where they move its drawing or repeat it"), [this]() {
		ForEachKind([this](const FString& Name, const FScreenEffectKind& Kind) {
			const bool bMoves = MovingOf(Kind.Plain).MovedShare > 0.0;
			TestEqual(Name, Kind.bFitsMask, bMoves || ScreenEffectsText::StageLayerEchoes(Drawn(Kind.Plain)).Count > 1);
		});
	});
}

#endif
