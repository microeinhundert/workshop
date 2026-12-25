#include "Crowd/CrowdLayout.h"

#include "Math/RandomStream.h"

#include "FrontOfHouse.h"
#include "VenueLayout.h"

namespace Perihelion::CrowdLayout
{
	namespace
	{
		/**
		 * The density the crowd thins to far from the barrier, relative like the crush's: `DensityScale` makes people a
		 * square metre of both.
		 */
		constexpr double BackDensity = 0.83;

		/**
		 * How much denser than that the crowd stands in the crush right at the barrier.
		 */
		constexpr double CrushDensity = 2.5;

		/**
		 * The distance from the barrier over which the crush falls to 1/e, metres.
		 */
		constexpr double CrushDepth = 24.0;

		/**
		 * How far off the centre line the crowd begins to thin toward the side walls, metres.
		 */
		constexpr double SideThinningStart = 19.0;

		/**
		 * How much of the centre's density is gone at the edge of the standing area, a share.
		 */
		constexpr double SideThinning = 0.45;

		/**
		 * The size of a cell of the grid the layout keeps its people in, metres: wider than any spacing it checks.
		 */
		constexpr double CellSize = 1.0;

		/**
		 * The grid's cells across the floor.
		 */
		constexpr int32 CellColumns = static_cast<int32>(2.0 * HalfWidth / CellSize) + 1;

		/**
		 * The grid's cells along the floor, from the barrier to the back.
		 */
		constexpr int32 CellRows = static_cast<int32>((BackEdge - FrontEdge) / CellSize) + 1;

		/**
		 * How far apart strangers stand at the density of one person a square metre, metres; friends of one group come
		 * as close as `MinimumSpacing`.
		 */
		constexpr double StrangerSpacing = 0.62;

		/**
		 * The closest a group member stands to the one beside them, metres.
		 */
		constexpr double MemberSpacingMinimum = 0.44;

		/**
		 * The farthest a group member stands from the one beside them, metres.
		 */
		constexpr double MemberSpacingMaximum = 0.66;

		/**
		 * The farthest a group member stands from the group's first, metres.
		 */
		constexpr double GroupReach = 1.5;

		/**
		 * The share of groups of 1 to 5 people, in that order: friends come in twos and threes, a few alone, a few in
		 * fours and fives.
		 */
		constexpr double GroupSizeShares[] = {0.26, 0.36, 0.21, 0.11, 0.06};

		/**
		 * The share of groups of two or more that turn to each other.
		 */
		constexpr double TalkingGroupShare = 0.14;

		/**
		 * The share of everyone who looks around the hall rather than at the stage.
		 */
		constexpr double LookingAroundShare = 0.025;

		/**
		 * How far, degrees, a watching person's facing strays from the stage's focus.
		 */
		constexpr double WatchingSpread = 9.0;

		/**
		 * The share of the crowd holding a phone.
		 */
		constexpr double PhoneShare = 0.21;

		/**
		 * The adult spread of standing heights about a body's own, a normal distribution's deviation, metres.
		 */
		constexpr double HeightDeviation = 0.068;

		/**
		 * The spread of builds about 1, a normal distribution's deviation.
		 */
		constexpr double BuildDeviation = 0.055;

		/**
		 * The black cotton a show's crew wears, washed many times, linear albedo.
		 */
		constexpr FLinearColor CrewBlack(0.022f, 0.022f, 0.024f);

		/**
		 * One colour of a palette the crowd is dressed from.
		 */
		struct FSwatch
		{
			/**
			 * The colour, linear albedo.
			 */
			FLinearColor Albedo;

			/**
			 * The share of the crowd that wears it, 0 to 1; a palette's shares sum to 1.
			 */
			double Share = 0.0;
		};

		/**
		 * What people wear to an arena show, linear albedo: black tees and hoodies above all, dark greys and navies,
		 * faded denim, a few white and heather tees, earth tones, and a few saturated tops.
		 */
		constexpr FSwatch Tops[] = {
			{FLinearColor(0.022, 0.022, 0.024), 0.40},
			{FLinearColor(0.040, 0.041, 0.044), 0.09},
			{FLinearColor(0.019, 0.024, 0.052), 0.07},
			{FLinearColor(0.110, 0.110, 0.112), 0.07},
			{FLinearColor(0.560, 0.550, 0.525), 0.07},
			{FLinearColor(0.240, 0.240, 0.236), 0.05},
			{FLinearColor(0.058, 0.062, 0.032), 0.04},
			{FLinearColor(0.085, 0.016, 0.020), 0.04},
			{FLinearColor(0.220, 0.150, 0.090), 0.04},
			{FLinearColor(0.080, 0.120, 0.180), 0.04},
			{FLinearColor(0.420, 0.040, 0.035), 0.02},
			{FLinearColor(0.560, 0.420, 0.040), 0.02},
			{FLinearColor(0.035, 0.150, 0.420), 0.02},
			{FLinearColor(0.380, 0.520, 0.040), 0.01},
			{FLinearColor(0.500, 0.100, 0.260), 0.02},
		};

		/**
		 * What people wear below: denim in its washes above all, black, then a few greys and khakis.
		 */
		constexpr FSwatch Bottoms[] = {
			{FLinearColor(0.045, 0.062, 0.105), 0.26},
			{FLinearColor(0.090, 0.120, 0.180), 0.14},
			{FLinearColor(0.022, 0.022, 0.024), 0.33},
			{FLinearColor(0.060, 0.060, 0.062), 0.12},
			{FLinearColor(0.240, 0.200, 0.135), 0.07},
			{FLinearColor(0.035, 0.045, 0.028), 0.08},
		};

		/**
		 * Hair: black and the browns, blonde, grey, a few red.
		 */
		constexpr FSwatch Hairs[] = {
			{FLinearColor(0.012, 0.010, 0.009), 0.24},
			{FLinearColor(0.035, 0.022, 0.014), 0.30},
			{FLinearColor(0.090, 0.055, 0.030), 0.23},
			{FLinearColor(0.360, 0.270, 0.150), 0.14},
			{FLinearColor(0.300, 0.290, 0.280), 0.05},
			{FLinearColor(0.240, 0.075, 0.030), 0.04},
		};

		/**
		 * The grid of people placed so far, by floor cell, for the spacing checks.
		 */
		class FFloorGrid
		{
		public:
			/**
			 * An empty floor.
			 */
			FFloorGrid()
			{
				Cells.SetNum(CellColumns * CellRows);
			}

			/**
			 * Whether a person may stand at a point: nobody closer than `Spacing`, or than `MinimumSpacing` for a
			 * member of the same group.
			 */
			bool IsFree(const TArray<FPerson>& People, const FVector2D Point, const double Spacing, const int32 Group) const
			{
				const int32 Column = ColumnOf(Point.X);
				const int32 Row = RowOf(Point.Y);

				for (int32 Neighbour = FMath::Max(0, Row - 1); Neighbour <= FMath::Min(CellRows - 1, Row + 1); ++Neighbour)
				{
					for (int32 Across = FMath::Max(0, Column - 1); Across <= FMath::Min(CellColumns - 1, Column + 1); ++Across)
					{
						for (const int32 Index : Cells[Neighbour * CellColumns + Across])
						{
							const FPerson& Other = People[Index];
							const double Distance = FVector2D::Distance(Point, FVector2D(Other.Position.X, Other.Position.Z));

							if (Distance < (Other.Group == Group ? MinimumSpacing : Spacing))
							{
								return false;
							}
						}
					}
				}

				return true;
			}

			/**
			 * Calls a function with everyone in the cells within a number of cells of a point's.
			 */
			void ForEachNear(const FVector2D Point, const int32 Around, const TFunctionRef<void(int32 Index)>& Call) const
			{
				const int32 Column = ColumnOf(Point.X);
				const int32 Row = RowOf(Point.Y);

				for (int32 Along = FMath::Max(0, Row - Around); Along <= FMath::Min(CellRows - 1, Row + Around); ++Along)
				{
					for (int32 Across = FMath::Max(0, Column - Around); Across <= FMath::Min(CellColumns - 1, Column + Around); ++Across)
					{
						for (const int32 Index : Cells[Along * CellColumns + Across])
						{
							Call(Index);
						}
					}
				}
			}

			/**
			 * Keeps a placed person in their cell.
			 */
			void Add(const FPerson& Person, const int32 Index)
			{
				Cells[RowOf(Person.Position.Z) * CellColumns + ColumnOf(Person.Position.X)].Add(Index);
			}

		private:
			/**
			 * The column of cells a point across the floor lies in; one off the floor counts to the edge's.
			 */
			static int32 ColumnOf(const double X)
			{
				return FMath::Clamp(static_cast<int32>((X + HalfWidth) / CellSize), 0, CellColumns - 1);
			}

			/**
			 * The row of cells a point along the floor lies in; one off the floor counts to the edge's.
			 */
			static int32 RowOf(const double Z)
			{
				return FMath::Clamp(static_cast<int32>((Z - FrontEdge) / CellSize), 0, CellRows - 1);
			}

			/**
			 * The people in each cell, by their index, row by row from the barrier.
			 */
			TArray<TArray<int32, TInlineAllocator<8>>> Cells;
		};

		/**
		 * A draw from the normal distribution, by the Box-Muller transform of two of the stream's draws.
		 */
		double Normal(const FRandomStream& Stream, const double Mean, const double Deviation)
		{
			const double First = FMath::Max(Stream.GetFraction(), UE_SMALL_NUMBER);
			const double Second = Stream.GetFraction();

			return Mean + Deviation * FMath::Sqrt(-2.0 * FMath::Loge(First)) * FMath::Cos(UE_TWO_PI * Second);
		}

		/**
		 * The index a draw picks from shares that sum to 1.
		 */
		template <typename TShares, typename TShareOf> int32 Pick(const FRandomStream& Stream, const TShares& Shares, TShareOf ShareOf)
		{
			double Draw = Stream.GetFraction();

			for (int32 Index = 0; Index < UE_ARRAY_COUNT(Shares); ++Index)
			{
				Draw -= ShareOf(Shares[Index]);

				if (Draw < 0.0)
				{
					return Index;
				}
			}

			return UE_ARRAY_COUNT(Shares) - 1;
		}

		/**
		 * A colour drawn from a palette, a little brighter or darker and a little warmer or cooler person to person, as
		 * fabrics and their wear differ.
		 */
		template <int32 Count> FLinearColor Draw(const FRandomStream& Stream, const FSwatch (&Swatches)[Count])
		{
			const FLinearColor Swatch = Swatches[Pick(Stream, Swatches, [](const FSwatch& Each) {
				return Each.Share;
			})].Albedo;
			const double Brightness = Stream.FRandRange(0.82, 1.18);
			const double Warmth = Stream.FRandRange(-0.04, 0.04);

			return FLinearColor(Swatch.R * Brightness * (1.0 + Warmth), Swatch.G * Brightness, Swatch.B * Brightness * (1.0 - Warmth));
		}

		/**
		 * A skin tone: the crowd of a European arena show, lighter tones the most common, every tone present. A tone of
		 * 0 to 1 runs through the measured skin albedos (`Albedo`), darkest, dark, light and lightest, a third of the
		 * way each.
		 */
		FLinearColor Skin(const FRandomStream& Stream)
		{
			constexpr FLinearColor Tones[] = {Albedo::DarkestSkin, Albedo::DarkSkin, Albedo::LightSkin, Albedo::LightestSkin};
			const double Tone = 3.0 * FMath::Clamp(Normal(Stream, 0.68, 0.22), 0.0, 1.0);
			const int32 Below = FMath::Min(FMath::FloorToInt32(Tone), 2);

			return FMath::Lerp(Tones[Below], Tones[Below + 1], static_cast<float>(Tone - Below));
		}

		/**
		 * Writes a colour into three look values from the first.
		 */
		void SetColour(FPerson& Person, const EPerihelionCrowdLook First, const FLinearColor& Colour)
		{
			const int32 Index = static_cast<int32>(First);
			Person.Look[Index] = Colour.R;
			Person.Look[Index + 1] = Colour.G;
			Person.Look[Index + 2] = Colour.B;
		}

		/**
		 * Colours a person: skin, hair, top and bottom.
		 */
		void Dress(const FRandomStream& Stream, FPerson& Person)
		{
			for (float& Value : Person.Look)
			{
				Value = 0.0f;
			}

			SetColour(Person, EPerihelionCrowdLook::SkinRed, Skin(Stream));
			SetColour(Person, EPerihelionCrowdLook::HairRed, Draw(Stream, Hairs));
			SetColour(Person, EPerihelionCrowdLook::TopRed, Draw(Stream, Tops));
			SetColour(Person, EPerihelionCrowdLook::BottomRed, Draw(Stream, Bottoms));
		}

		/**
		 * How far away someone of the same body still stands beside a person, metres.
		 */
		constexpr double DoubleReach = 2.5;

		/**
		 * How far away a neighbour stands who could be touched, metres: nobody's double comes this close.
		 */
		constexpr double ArmsReach = 0.95;

		/**
		 * How often a person changes clothes before they join the floor looking like someone in sight after all.
		 */
		constexpr int32 MostChanges = 24;

		/**
		 * How far away someone who looks the same altogether, in hair and top as well, still catches the eye, metres.
		 */
		constexpr double AlikeReach = 4.5;

		/**
		 * Whether two people wear a colour of the look alike: within an eighth of a channel, as the eye sees it.
		 */
		bool IsAlike(const FPerson& First, const FPerson& Second, const EPerihelionCrowdLook Red)
		{
			const int32 Index = static_cast<int32>(Red);

			for (int32 Channel = Index; Channel < Index + 3; ++Channel)
			{
				if (FMath::Abs(FMath::Pow(First.Look[Channel], 1.0f / 2.2f) - FMath::Pow(Second.Look[Channel], 1.0f / 2.2f)) > 0.125f)
				{
					return false;
				}
			}

			return true;
		}

		/**
		 * Gives a dressed person who joins the floor a body, so nobody stands beside their double: the one whose
		 * nearest wearer stands farthest, those far enough drawn between. Returns whether nobody in sight then looks
		 * the same altogether.
		 */
		bool Embody(const FRandomStream& Stream, const FFloorGrid& Grid, const TArray<FPerson>& People, FPerson& Person, const int32 BodyCount)
		{
			const FVector2D Point(Person.Position.X, Person.Position.Z);
			TArray<double, TInlineAllocator<16>> Merits;
			Merits.Init(DoubleReach, BodyCount);

			Grid.ForEachNear(Point, FMath::CeilToInt32(AlikeReach / CellSize), [&](const int32 Index) {
				const FPerson& Other = People[Index];
				const double Distance = FVector2D::Distance(Point, FVector2D(Other.Position.X, Other.Position.Z));
				const bool bIsAlike = Distance < AlikeReach && IsAlike(Person, Other, EPerihelionCrowdLook::TopRed) && IsAlike(Person, Other, EPerihelionCrowdLook::HairRed);
				// Someone who looks the same altogether counts as standing right here wherever in sight.
				Merits[Other.Body] = FMath::Min(Merits[Other.Body], bIsAlike ? 0.0 : Distance);
			});

			Person.Body = 0;

			for (int32 Body = 0; Body < BodyCount; ++Body)
			{
				Merits[Body] += Merits[Body] > 0.0 ? Stream.FRandRange(0.0, 0.05) : 0.0;
				Person.Body = Merits[Body] > Merits[Person.Body] ? Body : Person.Body;
			}

			return Merits[Person.Body] > ArmsReach;
		}

		/**
		 * Whether a point of the floor is where people may stand.
		 */
		bool IsStandingArea(const FVector2D Point)
		{
			if (FMath::Abs(Point.X) > HalfWidth || Point.Y < FrontEdge || Point.Y > BackEdge)
			{
				return false;
			}

			for (const FClearing& Clearing : Clearings)
			{
				if (Clearing.Contains(Point.X, Point.Y))
				{
					return false;
				}
			}

			return true;
		}

		/**
		 * A place for a further member of a group beside one of those already placed, the first of whom is `First`: at
		 * a friend's distance, on whichever side is free, within the group's reach of its anchor. None where a dozen
		 * tries find none.
		 */
		TOptional<FVector2D> BesideFriend(const FRandomStream& Stream, const FFloorGrid& Grid, const TArray<FPerson>& People, const int32 First, const FVector2D& Anchor, const double Spacing)
		{
			for (int32 Attempt = 0; Attempt < 12; ++Attempt)
			{
				const FVector& Friend = People[Stream.RandRange(First, People.Num() - 1)].Position;
				const FVector2D Beside(Friend.X, Friend.Z);
				const double Angle = Stream.FRandRange(0.0, UE_TWO_PI);
				const FVector2D Point = Beside + Stream.FRandRange(MemberSpacingMinimum, MemberSpacingMaximum) * FVector2D(FMath::Cos(Angle), FMath::Sin(Angle));

				if (FVector2D::Distance(Point, Anchor) <= GroupReach && IsStandingArea(Point) && Grid.IsFree(People, Point, Spacing, People[First].Group))
				{
					return Point;
				}
			}

			return {};
		}

		/**
		 * Lets a new person of a group join the floor at a point, dressed and built like nobody in sight as far as
		 * `MostChanges` of clothes reach.
		 */
		void Join(const FRandomStream& Stream, FFloorGrid& Grid, TArray<FPerson>& People, const FVector2D& Point, const int32 Group, const TConstArrayView<double> BodyHeights)
		{
			FPerson& Person = People.AddDefaulted_GetRef();
			Person.Position = FVector(Point.X, FloorHeight(Point.Y), Point.Y);
			Person.Group = Group;
			bool bIsTheirOwn = false;

			for (int32 Change = 0; Change < MostChanges && !bIsTheirOwn; ++Change)
			{
				Dress(Stream, Person);
				bIsTheirOwn = Embody(Stream, Grid, People, Person, BodyHeights.Num());
			}

			Person.Height = FMath::Clamp(Normal(Stream, BodyHeights[Person.Body], HeightDeviation), BodyHeights[Person.Body] - 0.2, BodyHeights[Person.Body] + 0.2);
			Person.Build = FMath::Clamp(Normal(Stream, 1.0, BuildDeviation), 0.88, 1.16);
			Person.bHoldsPhone = Stream.GetFraction() < PhoneShare;
			Person.Facing = Stream.GetFraction() < LookingAroundShare ? Stream.FRandRange(-180.0, 180.0) : FacingStage(Point.X, Point.Y) + Normal(Stream, 0.0, WatchingSpread);
			Grid.Add(Person, People.Num() - 1);
		}

		/**
		 * Turns a talking group in toward its own middle, each a little toward the stage still.
		 */
		void TurnInward(const FRandomStream& Stream, const TArrayView<FPerson> Members)
		{
			FVector2D Middle = FVector2D::ZeroVector;

			for (const FPerson& Member : Members)
			{
				Middle += FVector2D(Member.Position.X, Member.Position.Z) / Members.Num();
			}

			for (FPerson& Member : Members)
			{
				const FVector2D Toward = Middle - FVector2D(Member.Position.X, Member.Position.Z);
				Member.Facing = FMath::RadiansToDegrees(FMath::Atan2(-Toward.X, -Toward.Y)) + Stream.FRandRange(-15.0, 15.0);
			}
		}

		/**
		 * The density relative to the back's, before it is scaled to the crowd's count.
		 */
		double RelativeDensity(const double X, const double Z)
		{
			const double Depth = BackDensity + CrushDensity * FMath::Exp(-(Z - FrontEdge) / CrushDepth);
			const double Side = 1.0 - SideThinning * FMath::SmoothStep(SideThinningStart, HalfWidth, FMath::Abs(X));

			return Depth * Side;
		}

		/**
		 * The scale that makes the relative density, integrated over the standing area, the crowd's count: summed once
		 * over a 10 cm grid.
		 */
		double DensityScale()
		{
			constexpr double Step = 0.1;
			const int32 Rows = FMath::RoundToInt32((BackEdge - FrontEdge) / Step);
			const int32 Columns = FMath::RoundToInt32(2.0 * HalfWidth / Step);
			double People = 0.0;

			for (int32 Row = 0; Row < Rows; ++Row)
			{
				for (int32 Column = 0; Column < Columns; ++Column)
				{
					const FVector2D Middle(-HalfWidth + (Column + 0.5) * Step, FrontEdge + (Row + 0.5) * Step);
					People += IsStandingArea(Middle) ? RelativeDensity(Middle.X, Middle.Y) * Step * Step : 0.0;
				}
			}

			return PeopleCount / People;
		}

		/**
		 * The highest relative density anywhere: against the barrier on the centre line.
		 */
		const double HighestRelativeDensity = RelativeDensity(0.0, FrontEdge);
	}

	bool FClearing::Contains(const double PointX, const double PointZ) const
	{
		return FMath::Abs(PointX - X) <= HalfWidth && FMath::Abs(PointZ - Z) <= HalfDepth;
	}

	double FloorHeight(const double Z)
	{
		return FMath::Max(0.0, Z - VenueLayout::RakeStart) * VenueLayout::RakeSlope;
	}

	double FacingStage(const double X, const double Z)
	{
		return FMath::RadiansToDegrees(FMath::Atan2(X, Z - StageFocusZ));
	}

	double Density(const double X, const double Z)
	{
		static const double Scale = DensityScale();

		return IsStandingArea(FVector2D(X, Z)) ? Scale * RelativeDensity(X, Z) : 0.0;
	}

	TArray<FPerson> Lay(const int32 Seed, const TConstArrayView<double> BodyHeights)
	{
		check(!BodyHeights.IsEmpty());

		const FRandomStream Stream(Seed);
		FFloorGrid Grid;
		TArray<FPerson> People;
		People.Reserve(PeopleCount);
		int32 Group = 0;

		while (People.Num() < PeopleCount)
		{
			// A group's first member stands where the density draws them: a point of the floor kept by the density's
			// share of its highest value.
			const FVector2D Anchor(Stream.FRandRange(-HalfWidth, HalfWidth), Stream.FRandRange(FrontEdge, BackEdge));

			if (!IsStandingArea(Anchor) || Stream.GetFraction() * HighestRelativeDensity > RelativeDensity(Anchor.X, Anchor.Y))
			{
				continue;
			}

			const double Spacing = FMath::Max(MinimumSpacing, StrangerSpacing / FMath::Sqrt(Density(Anchor.X, Anchor.Y)));
			const int32 Size = FMath::Min(Pick(Stream, GroupSizeShares,
											  [](const double Share) {
				return Share;
			}) + 1,
				PeopleCount - People.Num());
			const bool bIsTalking = Size > 1 && Stream.GetFraction() < TalkingGroupShare;

			if (!Grid.IsFree(People, Anchor, Spacing, Group))
			{
				continue;
			}

			const int32 First = People.Num();
			Join(Stream, Grid, People, Anchor, Group, BodyHeights);

			for (int32 Member = 1; Member < Size; ++Member)
			{
				const TOptional<FVector2D> Point = BesideFriend(Stream, Grid, People, First, Anchor, Spacing);

				if (!Point)
				{
					break;
				}

				Join(Stream, Grid, People, *Point, Group, BodyHeights);
			}

			const int32 Placed = People.Num() - First;

			if (bIsTalking && Placed > 1)
			{
				TurnInward(Stream, MakeArrayView(People).Slice(First, Placed));
			}

			++Group;
		}

		return People;
	}

	TArray<FPerson> Crew(const int32 Seed, const TConstArrayView<double> BodyHeights)
	{
		check(!BodyHeights.IsEmpty());

		const FRandomStream Stream(static_cast<int32>(HashCombineFast(GetTypeHash(Seed), 0xF0)));
		TArray<FPerson> People;

		for (const FrontOfHouse::FCrewMember& Member : FrontOfHouse::Crew())
		{
			FPerson& Person = People.AddDefaulted_GetRef();
			Person.Position = Member.Position;
			Person.Facing = Member.Facing;
			Person.Group = INDEX_NONE - People.Num();
			Person.Body = Stream.RandRange(0, BodyHeights.Num() - 1);
			Person.Height = BodyHeights[Person.Body];
			Person.bIsWorking = true;
			Dress(Stream, Person);
			SetColour(Person, EPerihelionCrowdLook::TopRed, CrewBlack);
			SetColour(Person, EPerihelionCrowdLook::BottomRed, CrewBlack);
		}

		return People;
	}
}
