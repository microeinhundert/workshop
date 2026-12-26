#include "Svg/SvgColorText.h"

#include "Svg/SvgScanner.h"

namespace Perihelion::SvgColorText
{
	namespace
	{
		/**
		 * A colour CSS has a name for.
		 */
		struct FNamed
		{
			/**
			 * The name.
			 */
			const TCHAR* Name;

			/**
			 * The colour, two hexadecimal digits each for red, green and blue.
			 */
			uint32 Code;
		};

		/**
		 * Every one.
		 */
		constexpr FNamed Named[] = {
			{TEXT("aliceblue"), 0xF0F8FF},
			{TEXT("antiquewhite"), 0xFAEBD7},
			{TEXT("aqua"), 0x00FFFF},
			{TEXT("aquamarine"), 0x7FFFD4},
			{TEXT("azure"), 0xF0FFFF},
			{TEXT("beige"), 0xF5F5DC},
			{TEXT("bisque"), 0xFFE4C4},
			{TEXT("black"), 0x000000},
			{TEXT("blanchedalmond"), 0xFFEBCD},
			{TEXT("blue"), 0x0000FF},
			{TEXT("blueviolet"), 0x8A2BE2},
			{TEXT("brown"), 0xA52A2A},
			{TEXT("burlywood"), 0xDEB887},
			{TEXT("cadetblue"), 0x5F9EA0},
			{TEXT("chartreuse"), 0x7FFF00},
			{TEXT("chocolate"), 0xD2691E},
			{TEXT("coral"), 0xFF7F50},
			{TEXT("cornflowerblue"), 0x6495ED},
			{TEXT("cornsilk"), 0xFFF8DC},
			{TEXT("crimson"), 0xDC143C},
			{TEXT("cyan"), 0x00FFFF},
			{TEXT("darkblue"), 0x00008B},
			{TEXT("darkcyan"), 0x008B8B},
			{TEXT("darkgoldenrod"), 0xB8860B},
			{TEXT("darkgray"), 0xA9A9A9},
			{TEXT("darkgreen"), 0x006400},
			{TEXT("darkgrey"), 0xA9A9A9},
			{TEXT("darkkhaki"), 0xBDB76B},
			{TEXT("darkmagenta"), 0x8B008B},
			{TEXT("darkolivegreen"), 0x556B2F},
			{TEXT("darkorange"), 0xFF8C00},
			{TEXT("darkorchid"), 0x9932CC},
			{TEXT("darkred"), 0x8B0000},
			{TEXT("darksalmon"), 0xE9967A},
			{TEXT("darkseagreen"), 0x8FBC8F},
			{TEXT("darkslateblue"), 0x483D8B},
			{TEXT("darkslategray"), 0x2F4F4F},
			{TEXT("darkslategrey"), 0x2F4F4F},
			{TEXT("darkturquoise"), 0x00CED1},
			{TEXT("darkviolet"), 0x9400D3},
			{TEXT("deeppink"), 0xFF1493},
			{TEXT("deepskyblue"), 0x00BFFF},
			{TEXT("dimgray"), 0x696969},
			{TEXT("dimgrey"), 0x696969},
			{TEXT("dodgerblue"), 0x1E90FF},
			{TEXT("firebrick"), 0xB22222},
			{TEXT("floralwhite"), 0xFFFAF0},
			{TEXT("forestgreen"), 0x228B22},
			{TEXT("fuchsia"), 0xFF00FF},
			{TEXT("gainsboro"), 0xDCDCDC},
			{TEXT("ghostwhite"), 0xF8F8FF},
			{TEXT("gold"), 0xFFD700},
			{TEXT("goldenrod"), 0xDAA520},
			{TEXT("gray"), 0x808080},
			{TEXT("green"), 0x008000},
			{TEXT("greenyellow"), 0xADFF2F},
			{TEXT("grey"), 0x808080},
			{TEXT("honeydew"), 0xF0FFF0},
			{TEXT("hotpink"), 0xFF69B4},
			{TEXT("indianred"), 0xCD5C5C},
			{TEXT("indigo"), 0x4B0082},
			{TEXT("ivory"), 0xFFFFF0},
			{TEXT("khaki"), 0xF0E68C},
			{TEXT("lavender"), 0xE6E6FA},
			{TEXT("lavenderblush"), 0xFFF0F5},
			{TEXT("lawngreen"), 0x7CFC00},
			{TEXT("lemonchiffon"), 0xFFFACD},
			{TEXT("lightblue"), 0xADD8E6},
			{TEXT("lightcoral"), 0xF08080},
			{TEXT("lightcyan"), 0xE0FFFF},
			{TEXT("lightgoldenrodyellow"), 0xFAFAD2},
			{TEXT("lightgray"), 0xD3D3D3},
			{TEXT("lightgreen"), 0x90EE90},
			{TEXT("lightgrey"), 0xD3D3D3},
			{TEXT("lightpink"), 0xFFB6C1},
			{TEXT("lightsalmon"), 0xFFA07A},
			{TEXT("lightseagreen"), 0x20B2AA},
			{TEXT("lightskyblue"), 0x87CEFA},
			{TEXT("lightslategray"), 0x778899},
			{TEXT("lightslategrey"), 0x778899},
			{TEXT("lightsteelblue"), 0xB0C4DE},
			{TEXT("lightyellow"), 0xFFFFE0},
			{TEXT("lime"), 0x00FF00},
			{TEXT("limegreen"), 0x32CD32},
			{TEXT("linen"), 0xFAF0E6},
			{TEXT("magenta"), 0xFF00FF},
			{TEXT("maroon"), 0x800000},
			{TEXT("mediumaquamarine"), 0x66CDAA},
			{TEXT("mediumblue"), 0x0000CD},
			{TEXT("mediumorchid"), 0xBA55D3},
			{TEXT("mediumpurple"), 0x9370DB},
			{TEXT("mediumseagreen"), 0x3CB371},
			{TEXT("mediumslateblue"), 0x7B68EE},
			{TEXT("mediumspringgreen"), 0x00FA9A},
			{TEXT("mediumturquoise"), 0x48D1CC},
			{TEXT("mediumvioletred"), 0xC71585},
			{TEXT("midnightblue"), 0x191970},
			{TEXT("mintcream"), 0xF5FFFA},
			{TEXT("mistyrose"), 0xFFE4E1},
			{TEXT("moccasin"), 0xFFE4B5},
			{TEXT("navajowhite"), 0xFFDEAD},
			{TEXT("navy"), 0x000080},
			{TEXT("oldlace"), 0xFDF5E6},
			{TEXT("olive"), 0x808000},
			{TEXT("olivedrab"), 0x6B8E23},
			{TEXT("orange"), 0xFFA500},
			{TEXT("orangered"), 0xFF4500},
			{TEXT("orchid"), 0xDA70D6},
			{TEXT("palegoldenrod"), 0xEEE8AA},
			{TEXT("palegreen"), 0x98FB98},
			{TEXT("paleturquoise"), 0xAFEEEE},
			{TEXT("palevioletred"), 0xDB7093},
			{TEXT("papayawhip"), 0xFFEFD5},
			{TEXT("peachpuff"), 0xFFDAB9},
			{TEXT("peru"), 0xCD853F},
			{TEXT("pink"), 0xFFC0CB},
			{TEXT("plum"), 0xDDA0DD},
			{TEXT("powderblue"), 0xB0E0E6},
			{TEXT("purple"), 0x800080},
			{TEXT("rebeccapurple"), 0x663399},
			{TEXT("red"), 0xFF0000},
			{TEXT("rosybrown"), 0xBC8F8F},
			{TEXT("royalblue"), 0x4169E1},
			{TEXT("saddlebrown"), 0x8B4513},
			{TEXT("salmon"), 0xFA8072},
			{TEXT("sandybrown"), 0xF4A460},
			{TEXT("seagreen"), 0x2E8B57},
			{TEXT("seashell"), 0xFFF5EE},
			{TEXT("sienna"), 0xA0522D},
			{TEXT("silver"), 0xC0C0C0},
			{TEXT("skyblue"), 0x87CEEB},
			{TEXT("slateblue"), 0x6A5ACD},
			{TEXT("slategray"), 0x708090},
			{TEXT("slategrey"), 0x708090},
			{TEXT("snow"), 0xFFFAFA},
			{TEXT("springgreen"), 0x00FF7F},
			{TEXT("steelblue"), 0x4682B4},
			{TEXT("tan"), 0xD2B48C},
			{TEXT("teal"), 0x008080},
			{TEXT("thistle"), 0xD8BFD8},
			{TEXT("tomato"), 0xFF6347},
			{TEXT("turquoise"), 0x40E0D0},
			{TEXT("violet"), 0xEE82EE},
			{TEXT("wheat"), 0xF5DEB3},
			{TEXT("white"), 0xFFFFFF},
			{TEXT("whitesmoke"), 0xF5F5F5},
			{TEXT("yellow"), 0xFFFF00},
			{TEXT("yellowgreen"), 0x9ACD32},
		};

		/**
		 * The colour of a code.
		 */
		FSvgColor ColorOf(const uint32 Code)
		{
			return {.Red = (Code >> 16U & 0xFFU) / 255.0, .Green = (Code >> 8U & 0xFFU) / 255.0, .Blue = (Code & 0xFFU) / 255.0};
		}

		/**
		 * The colour of the digits after a `#`.
		 */
		TOptional<FSvgColor> HexOf(const FStringView Digits)
		{
			const int32 Count = Digits.Len();

			if (Count != 3 && Count != 4 && Count != 6 && Count != 8)
			{
				return {};
			}

			uint32 Values[8] = {};

			for (int32 Index = 0; Index < Count; ++Index)
			{
				const TCHAR Digit = Digits[Index];

				if (Digit >= TEXT('0') && Digit <= TEXT('9'))
				{
					Values[Index] = Digit - TEXT('0');
				}
				else if (Digit >= TEXT('a') && Digit <= TEXT('f'))
				{
					Values[Index] = Digit - TEXT('a') + 10;
				}
				else
				{
					return {};
				}
			}

			double Parts[4] = {0.0, 0.0, 0.0, 1.0};
			const bool bIsShort = Count < 6;

			for (int32 Part = 0; Part < (bIsShort ? Count : Count / 2); ++Part)
			{
				Parts[Part] = bIsShort ? Values[Part] / 15.0 : (16 * Values[2 * Part] + Values[2 * Part + 1]) / 255.0;
			}

			return FSvgColor{.Red = Parts[0], .Green = Parts[1], .Blue = Parts[2], .Opacity = Parts[3]};
		}

		/**
		 * A number of a colour's function, with what follows it.
		 */
		struct FPart
		{
			/**
			 * The number.
			 */
			double Value = 0.0;

			/**
			 * Whether it is a share in a hundred.
			 */
			bool bIsPercent = false;
		};

		/**
		 * One of a hue's three curves: red, green or blue at a share of the wheel.
		 */
		double HueAt(const double Turn, const double Saturation, const double Lightness, const double Ahead)
		{
			const double Place = FMath::Fmod(Ahead + 12.0 * Turn, 12.0);
			const double Reach = Saturation * FMath::Min(Lightness, 1.0 - Lightness);

			return Lightness - Reach * FMath::Clamp(FMath::Min(Place - 3.0, 9.0 - Place), -1.0, 1.0);
		}

		/**
		 * The colour of a function by its name and what stands within its brackets.
		 */
		TOptional<FSvgColor> FunctionOf(const FString& Name, FSvgScanner Scanner)
		{
			const bool bIsHue = Name.Equals(TEXT("hsl")) || Name.Equals(TEXT("hsla"));

			if (!bIsHue && !Name.Equals(TEXT("rgb")) && !Name.Equals(TEXT("rgba")))
			{
				return {};
			}

			FPart Parts[4] = {{}, {}, {}, {.Value = 1.0}};
			int32 Count = 0;
			Scanner.SkipSpace();

			while (!Scanner.Skip(TEXT(')')))
			{
				const TOptional<double> Number = Count < 4 ? Scanner.Number() : TOptional<double>();

				if (!Number.IsSet())
				{
					return {};
				}

				Parts[Count] = {.Value = Number.GetValue(), .bIsPercent = Scanner.Skip(TEXT('%'))};

				if (bIsHue && Count == 0 && Scanner.Peek() == TEXT('d') && !Scanner.Word().Equals(TEXT("deg")))
				{
					return {};
				}

				++Count;
				Scanner.SkipComma();

				if (Count == 3 && Scanner.Skip(TEXT('/')))
				{
					Scanner.SkipSpace();
				}
			}

			Scanner.SkipSpace();

			if (Count < 3 || !Scanner.IsAtEnd())
			{
				return {};
			}

			FSvgColor Color{.Opacity = FMath::Clamp(Parts[3].bIsPercent ? Parts[3].Value / 100.0 : Parts[3].Value, 0.0, 1.0)};

			if (bIsHue)
			{
				const double Turn = Parts[0].Value / 360.0 - FMath::FloorToDouble(Parts[0].Value / 360.0);
				const double Saturation = FMath::Clamp(Parts[1].Value / 100.0, 0.0, 1.0);
				const double Lightness = FMath::Clamp(Parts[2].Value / 100.0, 0.0, 1.0);
				Color.Red = HueAt(Turn, Saturation, Lightness, 0.0);
				Color.Green = HueAt(Turn, Saturation, Lightness, 8.0);
				Color.Blue = HueAt(Turn, Saturation, Lightness, 4.0);

				return Color;
			}

			Color.Red = FMath::Clamp(Parts[0].Value / (Parts[0].bIsPercent ? 100.0 : 255.0), 0.0, 1.0);
			Color.Green = FMath::Clamp(Parts[1].Value / (Parts[1].bIsPercent ? 100.0 : 255.0), 0.0, 1.0);
			Color.Blue = FMath::Clamp(Parts[2].Value / (Parts[2].bIsPercent ? 100.0 : 255.0), 0.0, 1.0);

			return Color;
		}
	}

	TOptional<FSvgColor> ColorOf(const FStringView Text)
	{
		const FString Small = SmallOf(TrimmedOf(Text));

		if (Small.Equals(TEXT("transparent")))
		{
			return FSvgColor{.Opacity = 0.0};
		}

		for (const FNamed& Color : Named)
		{
			if (Small.Equals(Color.Name))
			{
				return ColorOf(Color.Code);
			}
		}

		const FStringView View(Small);

		if (!View.IsEmpty() && View[0] == TEXT('#'))
		{
			return HexOf(View.Mid(1));
		}

		FSvgScanner Scanner(View);
		const FString Name(Scanner.Word());

		return Scanner.Skip(TEXT('(')) ? FunctionOf(Name, Scanner) : TOptional<FSvgColor>();
	}
}
