#include "Light/LightReachCheck.h"

#if WITH_EDITOR

#include "Components/PrimitiveComponent.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "HAL/IConsoleManager.h"
#include "Logging/StructuredLog.h"

#include "PerihelionStage.h"
#include "Stage/StageLog.h"
#include "StageSpace.h"

namespace
{
	using namespace Perihelion;

	/**
	 * How far a ray is asked to run, metres: past the hall's farthest corner.
	 */
	constexpr double Farthest = 200.0;

	/**
	 * How many rays that end apart are named, so a stage that is wholly wrong does not fill the log.
	 */
	constexpr int32 MostNamed = 12;

	/**
	 * Whether two reaches end in one place; both past the farthest are one.
	 */
	bool IsSame(const double One, const double Other)
	{
		return FMath::Abs(One - Other) < LightReachCheck::Tolerance;
	}

	/**
	 * How far along a ray the search for the next surface starts behind the last, metres.
	 */
	constexpr double PastSurface = 0.001;

	/**
	 * How far a ray runs by the stage's triangles, metres, `Farthest` where nothing stops it, leaving
	 * out what it meets before a distance along it.
	 */
	double ReachOf(const FLightStops& Stops, const FLightRays& Light, const FVector& Along, const double From)
	{
		const TOptional<FLightStop> Stop = Stops.First(Light.Start + From * Along, Along, Farthest - From, Light.PassedOver);

		return Stop ? From + Stop->Distance : Farthest;
	}

	/**
	 * Whether something holds for a ray that passes this one within the grazing distance where this one has run a
	 * distance: rays all round it are tried, down to a thirty-second of the grazing distance, since a surface met at
	 * a glance falls away by decimetres within a few millimetres.
	 */
	bool HoldsBeside(const FVector& Along, const double Distance, const TFunctionRef<bool(const FVector&)>& Holds)
	{
		constexpr int32 Beside = 16;
		constexpr int32 Halvings = 6;
		FVector Right;
		FVector Up;
		Along.FindBestAxisVectors(Right, Up);

		for (int32 Halving = 0; Halving < Halvings; ++Halving)
		{
			const double Off = LightReachCheck::GrazeMetres / (1 << Halving) / FMath::Max(Distance, 0.1);

			for (int32 Turn = 0; Turn < Beside; ++Turn)
			{
				const double Round = UE_DOUBLE_TWO_PI * Turn / Beside;

				if (Holds((Along + Off * (FMath::Cos(Round) * Right + FMath::Sin(Round) * Up)).GetSafeNormal()))
				{
					return true;
				}
			}
		}

		return false;
	}

	/**
	 * Whether edges explain that a ray ends elsewhere on the graphics card than by the stage's triangles.
	 *
	 * Where it ran on past surfaces the triangles have in its way, a ray beside it has to pass each of them. It then
	 * ends on the next surface they have on the same ray, or at an edge they have it pass, where a ray beside it ends.
	 * A ray beside it says nothing of where it ends behind an edge it passed: a few millimetres at the edge are
	 * centimetres tens of metres on, and decimetres along a wall met at a slant.
	 */
	bool Grazes(const FLightStops& Stops, const FLightRays& Light, const FVector& Along, const double Traced, const double Own)
	{
		double Passed = Light.Begins;
		double Met = Own;

		while (Met < Traced && !IsSame(Met, Traced))
		{
			const bool bIsEdge = HoldsBeside(Along, Met, [&Stops, &Light, Passed, Met](const FVector& Beside) {
				return ReachOf(Stops, Light, Beside, Passed) > Met + LightReachCheck::Tolerance;
			});

			if (!bIsEdge)
			{
				return false;
			}

			Passed = Met + PastSurface;
			Met = ReachOf(Stops, Light, Along, Passed);
		}

		return IsSame(Met, Traced) || HoldsBeside(Along, Traced, [&Stops, &Light, Passed, Traced](const FVector& Beside) {
			return IsSame(ReachOf(Stops, Light, Beside, Passed), Traced);
		});
	}

	/**
	 * How many frames a View has to stand before its reaches are compared: the camera is there with the first.
	 */
	constexpr int32 FramesToStand = 3;

	/**
	 * How many frames a comparison waits for its answer before the next one starts: it comes back within a handful, and
	 * never where nothing is traced.
	 */
	constexpr int32 FramesToAnswer = 240;

	/**
	 * A moment of the show to compare, from one of the Views.
	 */
	struct FMoment
	{
		/**
		 * The View.
		 */
		EPerihelionView View = EPerihelionView::Floor;

		/**
		 * The moment, seconds.
		 */
		double Seconds = 0.0;
	};

	/**
	 * A stage's moments compared one after another, each held once the one before has its answer: by the frames the
	 * game draws, never by the clock, since a game's first frames may take seconds.
	 */
	class FComparisons : public TSharedFromThis<FComparisons>
	{
	public:
		/**
		 * The moments of a stage to compare, in their order.
		 */
		FComparisons(APerihelionStage& InStage, TArray<FMoment>&& InMoments) : Stage(&InStage), Moments(MoveTemp(InMoments))
		{
		}

		/**
		 * Holds the first moment and goes on with every frame of the world.
		 */
		void Start()
		{
			Hold();
			Ticks = FWorldDelegates::OnWorldPostActorTick.AddLambda([This = AsShared()](UWorld* const Ticked, ELevelTick /*Kind*/, float /*Seconds*/) {
				This->Tick(Ticked);
			});
		}

	private:
		/**
		 * Holds the show at the next moment, frozen as a capture holds it, in its View: the same rays each time, with
		 * nothing of the rig moving between the two looks at them.
		 */
		void Hold()
		{
			FPerihelionViewCommand View;
			View.View = Moments[Next].View;
			Stage->SetView(View);

			FPerihelionTransport Transport;
			Transport.Seconds = Moments[Next].Seconds;
			Transport.bIsPlaying = false;
			Stage->SetTransport(Transport);
			Stage->Freeze();
			Frames = 0;
			bIsAnswered = false;
		}

		/**
		 * Goes on by a frame, once every actor of it has moved: compares the moment as its View stands, and after its
		 * answer holds the next one or, after the last, quits the game.
		 */
		void Tick(const UWorld* const Ticked)
		{
			if (!Stage.IsValid())
			{
				// Lets go of this last, which the delegate holds.
				FWorldDelegates::OnWorldPostActorTick.Remove(FDelegateHandle(Ticks));

				return;
			}

			if (Ticked != Stage->GetWorld())
			{
				return;
			}

			if (++Frames == FramesToStand)
			{
				Compare();
			}

			if (!bIsAnswered && Frames < FramesToStand + FramesToAnswer)
			{
				return;
			}

			if (++Next < Moments.Num())
			{
				Hold();

				return;
			}

			GEngine->Exec(Stage->GetWorld(), TEXT("quit"));
			FWorldDelegates::OnWorldPostActorTick.Remove(FDelegateHandle(Ticks));
		}

		/**
		 * Asks for the reaches of the frame the stage has just moved to and logs how they compare with its triangles as
		 * they stand in it: an error where a ray ends apart with nothing to explain it.
		 */
		void Compare()
		{
			const FString Title = FString::Printf(TEXT("%s, %.2f s"), *StaticEnum<EPerihelionView>()->GetNameStringByValue(static_cast<int64>(Moments[Next].View)), Stage->GetState().Seconds);

			// With every light dark nothing is traced, so nothing would come back.
			if (Stage->Reaches().Asked().IsEmpty())
			{
				UE_LOGFMT(LogPerihelionStage, Display, "{Line}", LightReachCheck::FFindings().Line(Title));
				bIsAnswered = true;

				return;
			}

			const TSharedRef<FLightStops> Stops = MakeShared<FLightStops>(*Stage);
			Stage->Reaches().ReadNext([This = AsShared(), Asked = Next, Stops, Title, Lights = TArray<FLightRays>(Stage->Reaches().Asked())](TArray<float>&& Reaches) {
				const LightReachCheck::FFindings Found = LightReachCheck::Compare(Lights, Reaches, *Stops);
				UE_LOGFMT(LogPerihelionStage, Display, "{Line}", Found.Line(Title));

				for (const FString& Ray : Found.Named)
				{
					UE_LOGFMT(LogPerihelionStage, Error, "The lights' reaches at {Title}: {Ray}", Title, Ray);
				}

				This->bIsAnswered |= Asked == This->Next;
			});
		}

		/**
		 * The stage.
		 */
		TWeakObjectPtr<APerihelionStage> Stage;

		/**
		 * The moments, in their order.
		 */
		TArray<FMoment> Moments;

		/**
		 * The moment held now, by its place among them.
		 */
		int32 Next = 0;

		/**
		 * How many frames it has been held.
		 */
		int32 Frames = 0;

		/**
		 * Whether it is compared.
		 */
		bool bIsAnswered = false;

		/**
		 * What the world's frames call this by.
		 */
		FDelegateHandle Ticks;
	};

	/**
	 * The moments the console names, a View and a moment in seconds after another; none where one of them is not that.
	 */
	TArray<FMoment> MomentsOf(const TArray<FString>& Arguments)
	{
		TArray<FMoment> Moments;

		for (int32 Pair = 0; Pair < Arguments.Num(); Pair += 2)
		{
			const int64 View = StaticEnum<EPerihelionView>()->GetValueByNameString(Arguments[Pair]);

			if (View == INDEX_NONE || !Arguments.IsValidIndex(Pair + 1) || !Arguments[Pair + 1].IsNumeric())
			{
				return {};
			}

			Moments.Add({.View = static_cast<EPerihelionView>(View), .Seconds = FCString::Atod(*Arguments[Pair + 1])});
		}

		return Moments;
	}

	/**
	 * Compares the moments the console names on the world's stage and quits the game after the last.
	 */
	// NOLINTNEXTLINE(misc-const-correctness): the console's delegate hands its world over as one that may change.
	void CompareMoments(const TArray<FString>& Arguments, UWorld* const World)
	{
		TArray<FMoment> Moments = MomentsOf(Arguments);
		const TActorIterator<APerihelionStage> Stage(World);

		if (Moments.IsEmpty() || !Stage)
		{
			UE_LOGFMT(LogPerihelionStage, Error, "Perihelion.LightReach.Compare needs a stage and, for each moment to compare, a View and the show's seconds, such as Crane 17.5 Hall 20.");

			return;
		}

		MakeShared<FComparisons>(**Stage, MoveTemp(Moments))->Start();
	}

	/**
	 * The console's name for it.
	 */
	FAutoConsoleCommandWithWorldAndArgs CompareCommand(TEXT("Perihelion.LightReach.Compare"),
		TEXT("<View> <seconds> [<View> <seconds> …]: holds the show at each moment in its View in turn, sets the reaches a frame of it traces beside those of the stage's own triangles, logs an error for each ray they part over, and quits after the last."),
		FConsoleCommandWithWorldAndArgsDelegate::CreateStatic(&CompareMoments));
}

namespace Perihelion::LightReachCheck
{
	FString FFindings::Line(const FString& Title) const
	{
		return FString::Printf(TEXT("The lights' reaches at %s: of %d rays %d end where the stage's triangles have it, %d graze an edge and %d are apart."), *Title, Rays, Same, Grazing, Apart);
	}

	FFindings Compare(const TConstArrayView<FLightRays> Lights, const TConstArrayView<float> Reaches, const FLightStops& Stops)
	{
		FFindings Found;

		for (const FLightRays& Light : Lights)
		{
			for (int32 Ray = 0; Ray < Light.Size.X * Light.Size.Y; ++Ray)
			{
				const FIntPoint At(Ray % Light.Size.X, Ray / Light.Size.X);
				const FVector Along = Light.Direction(At);
				const FIntPoint Texel = Light.Texel + At;
				const double Traced = FMath::Min(Reaches[Texel.Y * LightReachLayout::ReachWidth + Texel.X] / StageSpace::CentimetresPerMetre, Farthest);
				const double Own = ReachOf(Stops, Light, Along, Light.Begins);
				++Found.Rays;

				if (IsSame(Traced, Own))
				{
					++Found.Same;
				}
				else if (Grazes(Stops, Light, Along, Traced, Own))
				{
					++Found.Grazing;
				}
				else if (++Found.Apart <= MostNamed)
				{
					const TOptional<FLightStop> Stop = Stops.First(Light.Start + Light.Begins * Along, Along, Farthest - Light.Begins, Light.PassedOver);
					Found.Named.Add(FString::Printf(TEXT("a ray from %s along %s runs %.2f m, by the triangles %.2f m to %s"), *Light.Start.ToCompactString(), *Along.ToString(), Traced, Own, Stop ? *Stop->Piece.Component->GetName() : TEXT("nothing")));
				}
			}
		}

		return Found;
	}
}

#endif
