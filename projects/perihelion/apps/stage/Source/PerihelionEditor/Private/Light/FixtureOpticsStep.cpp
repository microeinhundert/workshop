#include "Engine/Texture2D.h"
#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionTextureObjectParameter.h"
#include "Math/RandomStream.h"

#include "FixtureOptics.h"
#include "Kernel/GeneratorContext.h"
#include "Kernel/GeneratorStep.h"
#include "Kernel/MaterialAssetWriter.h"
#include "StageAssets.h"
#include "Surfaces/PeriodicNoise.h"
#include "Surfaces/TextureBaker.h"

namespace Perihelion::FixtureOpticsAssets
{
	namespace
	{
		using namespace FixtureOptics;

		/**
		 * A sum of plane waves of random directions, wavelengths and phases: smooth noise of mean 0 and spread about
		 * 0.5, whose level lines wander as tangled curves.
		 */
		struct FWaves
		{
			/**
			 * Each wave's direction times its wave number, radians a gate radius.
			 */
			TArray<FVector2D> Directions;

			/**
			 * Each wave's phase, radians.
			 */
			TArray<double> Phases;

			/**
			 * Draws a number of waves from a seed, their wave numbers between two bounds, radians a gate radius.
			 */
			FWaves(const int32 Seed, const int32 Count, const double Lowest, const double Highest)
			{
				const FRandomStream Stream(Seed);

				for (int32 Wave = 0; Wave < Count; ++Wave)
				{
					const double Angle = Stream.FRandRange(0.0, UE_DOUBLE_PI);
					Directions.Add(FVector2D(FMath::Cos(Angle), FMath::Sin(Angle)) * Stream.FRandRange(Lowest, Highest));
					Phases.Add(Stream.FRandRange(0.0, UE_DOUBLE_TWO_PI));
				}
			}

			/**
			 * The noise at a point, gate radii.
			 */
			double At(const FVector2D& Point) const
			{
				double Sum = 0.0;

				for (int32 Wave = 0; Wave < Directions.Num(); ++Wave)
				{
					Sum += FMath::Sin((Point | Directions[Wave]) + Phases[Wave]);
				}

				return Sum / FMath::Sqrt(static_cast<double>(Directions.Num()));
			}
		};

		/**
		 * Value noise over a gobo's tile with cells of a pitch, gate radii, in [0, 1).
		 */
		double DiscNoise(const FVector2D& Point, const double Pitch, const int32 Seed)
		{
			const int32 Cells = FMath::RoundToInt32(2.0 * GoboTileReach / Pitch);
			return PeriodicNoise::Value(Point / (2.0 * GoboTileReach) + FVector2D(0.5), FIntPoint(Cells), Seed);
		}

		/**
		 * A shape strewn over a gobo, in gate radii.
		 */
		struct FStrewn
		{
			/**
			 * Its middle.
			 */
			FVector2D Centre;

			/**
			 * How far it reaches from its middle, along and across.
			 */
			FVector2D Reach;

			/**
			 * The angle it lies at, radians.
			 */
			double Radians = 0.0;

			/**
			 * A point of the gobo in the shape's own axes, as shares of its reach.
			 */
			FVector2D Within(const FVector2D& Point) const
			{
				return (Point - Centre).GetRotated(-FMath::RadiansToDegrees(Radians)) / Reach;
			}
		};

		/**
		 * Whether a leaf covers a point given in its own axes: a blade that swells a third of the way up from its stem
		 * and runs out to a tip, its midrib left closed.
		 */
		bool IsOnLeaf(const FVector2D& Within)
		{
			const double Up = (Within.X + 1.0) / 2.0;

			if (Up <= 0.0 || Up >= 1.0)
			{
				return false;
			}

			// Its half width climbs steeply from the stem and falls straight to the tip, 1 at its widest.
			const double HalfWidth = 2.88 * FMath::Pow(Up, 0.6) * (1.0 - Up);
			const double Off = FMath::Abs(Within.Y);
			return Off < HalfWidth && (Off > 0.1 * (1.0 - Up) || Up > 0.8);
		}

		/**
		 * The twelve gobos, each a transmission at a point of its disc in gate radii: the rotating wheel's Tangle,
		 * Slashes, Leaves, Grain, Shards and Water glass, then the static wheel's Three rings, Dash ring, Dots, Blades,
		 * Stars and Gravel (`FFixturePersonality`'s names). Each is drawn from code and a fixed seed, in the manner of
		 * its namesake in a high-end profile's wheels: etched metal (open or closed) but for the water glass, a
		 * dichroic glass that passes between a quarter and all.
		 */
		class FGobos
		{
		public:
			/**
			 * Strews the leaves, shards and stars from their seeds: the gobos are the same on every run.
			 */
			FGobos() : Tangle(4101, 9, 3.0, 7.0), Water(4106, 12, 2.0, 6.0)
			{
				const FRandomStream LeafStream(4103);

				for (int32 Leaf = 0; Leaf < 46; ++Leaf)
				{
					// The golden angle keeps the leaves apart, a little of each at random.
					const double Radius = FMath::Sqrt((Leaf + LeafStream.FRandRange(0.0, 1.0)) / 46.0);
					const double Angle = Leaf * 2.39996323 + LeafStream.FRandRange(-0.25, 0.25);
					const double Length = LeafStream.FRandRange(0.11, 0.18);
					Leaves.Add({FVector2D(FMath::Cos(Angle), FMath::Sin(Angle)) * Radius, FVector2D(Length, Length * LeafStream.FRandRange(0.32, 0.46)), LeafStream.FRandRange(0.0, UE_DOUBLE_TWO_PI)});
				}

				const FRandomStream ShardStream(4105);

				for (int32 Shard = 0; Shard < 26; ++Shard)
				{
					Shards.Add(FVector2D(ShardStream.FRandRange(-1.1, 1.1), ShardStream.FRandRange(-1.1, 1.1)));
				}

				const FRandomStream StarStream(4111);

				for (int32 Star = 0; Star < 22; ++Star)
				{
					const double Radius = FMath::Sqrt(StarStream.FRand()) * 0.9;
					const double Angle = StarStream.FRandRange(0.0, UE_DOUBLE_TWO_PI);
					Stars.Add({FVector2D(FMath::Cos(Angle), FMath::Sin(Angle)) * Radius, FVector2D(StarStream.FRandRange(0.05, 0.12)), StarStream.FRandRange(0.0, UE_DOUBLE_TWO_PI)});
				}
			}

			/**
			 * The transmission of a gobo (its tile in `GoboTexture`) at a point of its disc, gate radii: 0 past its
			 * aperture.
			 */
			double At(const int32 Tile, const FVector2D& Point) const
			{
				const double Radius = Point.Size();

				if (Radius > GoboAperture)
				{
					return 0.0;
				}

				const double Angle = FMath::Atan2(Point.Y, Point.X);

				/**
				 * What etched metal passes: all where it is open, nothing where it is closed.
				 */
				const auto Open = [](const bool bIsOpen) {
					return bIsOpen ? 1.0 : 0.0;
				};

				switch (Tile)
				{
					case 0:
						// Tangle: the level lines of smooth noise, a web of wandering open lines.
						return Open(FMath::Abs(Tangle.At(Point)) < 0.07);

					case 1:
					{
						// Slashes: rows of open bars of random lengths, leaning across the gate.
						const FVector2D Turned = Point.GetRotated(35.0);
						const int32 Row = FMath::FloorToInt32(Turned.Y / 0.17);
						const double InRow = Turned.Y / 0.17 - Row;
						const double From = PeriodicNoise::Hash(FIntPoint(Row, 0), 4102) * 1.4 - 1.2;
						const double To = From + 0.4 + PeriodicNoise::Hash(FIntPoint(Row, 1), 4102) * 1.2;
						return Open(InRow > 0.22 && InRow < 0.72 && Turned.X > From && Turned.X < To);
					}

					case 2:
						// Leaves: open leaves strewn over the gate.
						return Open(Leaves.ContainsByPredicate([&Point](const FStrewn& Leaf) {
							return IsOnLeaf(Leaf.Within(Point));
						}));

					case 3:
						// Grain: a fine speckle of open flecks.
						return Open(DiscNoise(Point, 0.045, 4104) > 0.6);

					case 4:
					{
						// Shards: broken glass, open cells between dark seams.
						double Nearest = TNumericLimits<double>::Max();
						double Next = TNumericLimits<double>::Max();

						for (const FVector2D& Shard : Shards)
						{
							const double Distance = FVector2D::Distance(Point, Shard);
							Next = Distance < Nearest ? Nearest : FMath::Min(Next, Distance);
							Nearest = FMath::Min(Nearest, Distance);
						}

						return Open(Next - Nearest > 0.045);
					}

					case 5:
						// Water glass: rippled glass that passes between a quarter and all.
						return FMath::Clamp(0.62 + 0.38 * Water.At(Point * 1.4), 0.25, 1.0);

					case 6:
						// Three rings.
						return Open((Radius > 0.14 && Radius < 0.26) || (Radius > 0.46 && Radius < 0.58) || (Radius > 0.78 && Radius < 0.92));

					case 7:
						// Dash ring: a ring broken into eighteen dashes.
						return Open(Radius > 0.62 && Radius < 0.84 && FMath::Frac(Angle * 18.0 / UE_DOUBLE_TWO_PI) < 0.62);

					case 8:
					{
						// Dots: round holes on a hexagonal lattice.
						constexpr double Pitch = 0.22;
						const double Row = FMath::RoundToDouble(Point.Y / (Pitch * 0.866));
						const double Shift = FMath::Fmod(FMath::Abs(Row), 2.0) * Pitch * 0.5;
						const double Column = FMath::RoundToDouble((Point.X - Shift) / Pitch);
						const FVector2D Centre(Column * Pitch + Shift, Row * Pitch * 0.866);
						return Open(FVector2D::Distance(Point, Centre) < 0.075 && Radius < 0.98);
					}

					case 9:
						// Blades: nine open wedges round a closed hub.
						return Open(Radius > 0.12 && FMath::Frac(Angle * 9.0 / UE_DOUBLE_TWO_PI) < 0.45);

					case 10:
						// Stars: five-pointed stars strewn over the gate.
						return Open(Stars.ContainsByPredicate([&Point](const FStrewn& Star) {
							const FVector2D Within = Star.Within(Point);
							const double Arm = FMath::Pow(FMath::Abs(FMath::Cos(2.5 * FMath::Atan2(Within.Y, Within.X))), 4.0);
							return Within.Size() < 0.4 + 0.6 * Arm;
						}));

					case 11:
						// Gravel: coarse open blobs.
						return Open(0.65 * DiscNoise(Point, 0.2, 4112) + 0.35 * DiscNoise(Point, 0.08, 4113) > 0.55);

					default:
						return 1.0;
				}
			}

		private:
			/**
			 * The noise whose level lines are the Tangle's.
			 */
			FWaves Tangle;

			/**
			 * The noise of the Water glass's ripples.
			 */
			FWaves Water;

			/**
			 * The leaves strewn over the gobo Leaves.
			 */
			TArray<FStrewn> Leaves;

			/**
			 * The middles of the Shards' cells, some past the gate's edge so its cells there look cut off.
			 */
			TArray<FVector2D> Shards;

			/**
			 * The stars strewn over the gobo Stars.
			 */
			TArray<FStrewn> Stars;
		};

		/**
		 * The gobos' texture's pattern: each gobo in its tile, its disc filling the tile's `GoboTileReach`.
		 */
		FTexturePattern GobosPattern()
		{
			const TSharedRef<const FGobos> Gobos = MakeShared<const FGobos>();
			FTexturePattern Pattern;
			Pattern.Name = GoboTexture;
			Pattern.Width = GoboAtlasTiles * GoboTileTexels;
			Pattern.Height = GoboAtlasTiles * GoboTileTexels;
			Pattern.Content = ETextureContent::Mask;
			Pattern.Supersampling = 3;
			Pattern.bIsKeptWhole = true;
			Pattern.Value = [Gobos](const FVector2D Point) {
				const FVector2D Scaled = Point * GoboAtlasTiles;
				const int32 Column = FMath::Clamp(FMath::FloorToInt32(Scaled.X), 0, GoboAtlasTiles - 1);
				const int32 Row = FMath::Clamp(FMath::FloorToInt32(Scaled.Y), 0, GoboAtlasTiles - 1);
				const FVector2D InTile = Scaled - FVector2D(Column, Row);
				const FVector2D Disc = FVector2D(InTile.X - 0.5, 0.5 - InTile.Y) * 2.0 * GoboTileReach;
				return FLinearColor(static_cast<float>(Gobos->At(Row * GoboAtlasTiles + Column, Disc)), 0.0f, 0.0f, 1.0f);
			};
			return Pattern;
		}

		/**
		 * The animation wheel's pattern over its angle (across) and its radius (down, hub to rim): an aluminium
		 * breakup, irregular holes a sixth of the gate wide and longer toward the rim, round a closed hub, so the gate
		 * shows a dozen of them drifting by as the wheel turns: water, fire or cloud with a gobo behind it.
		 */
		FTexturePattern AnimationPattern()
		{
			FTexturePattern Pattern;
			Pattern.Name = AnimationTexture;
			Pattern.Width = AnimationTexelsRound;
			Pattern.Height = AnimationTexelsOut;
			Pattern.Content = ETextureContent::Mask;
			Pattern.Supersampling = 3;
			Pattern.bIsKeptWhole = true;
			Pattern.Value = [](const FVector2D Point) {
				const float Holes = PeriodicNoise::Fractal(Point, FIntPoint(116, 16), 2, 4121);
				return FLinearColor(Point.Y > 0.25 && Holes > 0.5f ? 1.0f : 0.0f, 0.0f, 0.0f, 1.0f);
			};
			return Pattern;
		}

		/**
		 * The blank that stands for the images' atlas until the rig sets it: black, linear.
		 */
		FTexturePattern BlankPattern()
		{
			FTexturePattern Pattern;
			Pattern.Name = BlankImages;
			Pattern.Width = 4;
			Pattern.Height = 4;
			Pattern.Content = ETextureContent::Masks;
			Pattern.Supersampling = 1;
			Pattern.Value = [](const FVector2D) {
				return FLinearColor::Black;
			};
			return Pattern;
		}

		/**
		 * A texture object parameter for the images' atlas, the blank its default.
		 */
		FGraphValue ImagesObject(FMaterialGraph& Graph, UTexture& Blank)
		{
			UMaterialExpressionTextureObjectParameter* const Images = Cast<UMaterialExpressionTextureObjectParameter>(UMaterialEditingLibrary::CreateMaterialExpression(&Graph.GetMaterial(), UMaterialExpressionTextureObjectParameter::StaticClass()));
			Images->ParameterName = ImagesParameter;
			Images->Texture = &Blank;
			Images->SamplerType = SAMPLERTYPE_LinearColor;
			return FGraphValue{.Graph = &Graph, .Expression = Images};
		}

		/**
		 * The image material: one head's image over its tile (`StageOpticsImage`), from its vector parameters.
		 */
		TValueOrError<void, FString> BuildImage(FMaterialGraph& Graph, UTexture& Gobos, UTexture& Wheel)
		{
			TArray<TPair<FName, FGraphValue>> Inputs = {{TEXT("Coordinates"), Graph.TextureCoordinate(0)}, {TEXT("Gobos"), Graph.TextureObject(Gobos)}, {TEXT("Wheel"), Graph.TextureObject(Wheel)}};

			for (const TCHAR* const Name : ImageVectorNames())
			{
				Inputs.Add({Name, Graph.Colour(Name, FLinearColor::Black)});
			}

			const TCHAR* const Body = TEXT(R"hlsl(
				float3 Blades[4] = {Blade0, Blade1, Blade2, Blade3};
				return StageOpticsImage(Coordinates, Field, NearColour, FarColour, Rotating, Static, Animation, Prism, Blades, Gobos, GobosSampler, Wheel, WheelSampler);
			)hlsl");
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Image"), CMOT_Float3, Body, Inputs, {TEXT("StageOptics.ush")}));
			return MakeValue();
		}

		/**
		 * The light function: the head's tile as its pool blurs it (`FPoolBlur`), the lens's defocus and the share of
		 * the light a frost spreads further. The tile holds each band as a share of the light's own colour
		 * (`FHeadImage::Envelope`), which the light carries, and an element of the train only ever takes light, so the
		 * engine's colour atlas (`r.LightFunctionAtlas.Format=1`), which holds shares from 0 to 1, takes it as it is.
		 * The atlas hands a spot light's function its position in the cone as its texture coordinate, up the light's z
		 * axis (the gate's top) across and its y axis (the image's right) down.
		 */
		TValueOrError<void, FString> BuildLightFunction(FMaterialGraph& Graph, UTexture& Blank)
		{
			UMaterial& Material = Graph.GetMaterial();
			// The texture coordinate it reads makes the translator take it for one that moves its coordinates and keep
			// it out of the light function atlas, which would light the head unshaped (`HLSLMaterialTranslator.cpp`);
			// the coordinate is the slot's own, so it draws there as it is.
			Material.bForceCompatibleWithLightFunctionAtlas = true;

			const TPair<FName, FGraphValue> Inputs[] = {
				{TEXT("Coordinates"), Graph.TextureCoordinate(0)},
				{TEXT("Images"), ImagesObject(Graph, Blank)},
				{TEXT("Tile"), Graph.Scalar(TileParameter, 0.0f)},
				{TEXT("Blur"), Graph.Colour(PoolBlurParameter, FLinearColor::Black)},
			};
			const TCHAR* const Body = TEXT(R"hlsl(
				const float2 Field = float2(Coordinates.y, Coordinates.x) * 2.0 - 1.0;
				const float3 Focused = StageOpticsBlurred(Images, ImagesSampler, Tile, Field, Blur.x, false);

				if (Blur.y <= 0.0)
				{
					return Focused;
				}

				// A frost's light is spread by the frost and the lens both: the root of the sum of their deviations' squares.
				return lerp(Focused, StageOpticsBlurred(Images, ImagesSampler, Tile, Field, length(Blur.xz), true), Blur.y);
			)hlsl");
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("Projection"), CMOT_Float3, Body, Inputs, {TEXT("StageOptics.ush")}));
			return MakeValue();
		}

		/**
		 * Bakes the three textures, writes the two materials that sample them and compiles both; fails at the first
		 * that does not.
		 */
		TValueOrError<void, FString> Write(FGeneratorContext& Context)
		{
			TArray<UTexture2D*> Baked;

			for (const FTexturePattern& Pattern : {GobosPattern(), AnimationPattern(), BlankPattern()})
			{
				TValueOrError<UTexture2D*, FString> Texture = TextureBaker::Bake(Context, Pattern);

				if (Texture.HasError())
				{
					return MakeError(Texture.StealError());
				}

				Baked.Add(Texture.GetValue());
			}

			const FMaterialSettings ImageSettings = {.Domain = MD_Surface, .Blend = BLEND_Opaque, .ShadingModel = MSM_Unlit};
			const TValueOrError<UMaterial*, FString> Image = MaterialAssetWriter::WriteGraphMaterial(Context, ImageMaterial, ImageSettings, [&Baked](FMaterialGraph& Graph) {
				return BuildImage(Graph, *Baked[0], *Baked[1]);
			});

			if (Image.HasError())
			{
				return MakeError(Image.GetError());
			}

			const FMaterialSettings ProjectionSettings = {.Domain = MD_LightFunction, .Blend = BLEND_Opaque, .ShadingModel = MSM_Unlit};
			const TValueOrError<UMaterial*, FString> Projection = MaterialAssetWriter::WriteGraphMaterial(Context, LightFunctionMaterial, ProjectionSettings, [&Baked](FMaterialGraph& Graph) {
				return BuildLightFunction(Graph, *Baked[2]);
			});

			if (Projection.HasError())
			{
				return MakeError(Projection.GetError());
			}

			return MaterialAssetWriter::Compile(TArray<UMaterialInterface*>{Image.GetValue(), Projection.GetValue()});
		}
	}
}

/**
 * The moving heads' optics: the gobos and the animation wheel baked from their designs, the material that draws a
 * head's image and the light function that projects it.
 */
PERIHELION_GENERATOR_STEP(FixtureOptics, Perihelion::StepOrder::Textures)
{
	return Perihelion::FixtureOpticsAssets::Write(Context);
}
