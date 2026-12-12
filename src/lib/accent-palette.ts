export type AccentColor = "blue" | "violet" | "emerald" | "rose" | "amber";

export interface AccentPalette {
  hue: number;
  saturation: string;
  lightness: string;
  primary: string;
  ring: string;
  primaryMuted: string;
  primaryGlow: string;
  secondary: string;
  secondaryMuted: string;
  accent: string;
  accentMuted: string;
  success: string;
  successMuted: string;
  warning: string;
  warningMuted: string;
  destructive: string;
  destructiveMuted: string;
  gradients: {
    primary: string;
    success: string;
    warning: string;
    destructive: string;
    secondary: string;
    sunset: string;
    ocean: string;
  };
}

export const ACCENT_PALETTES_V2: Record<"light" | "dark", Record<AccentColor, AccentPalette>> = {
  light: {
    emerald: {
      hue: 159, saturation: "59%", lightness: "30%",
      primary: "159 59% 30%", ring: "159 59% 30%",
      primaryMuted: "159 40% 93%", primaryGlow: "158 64% 52%",
      secondary: "180 45% 35%", secondaryMuted: "180 30% 93%",
      accent: "140 50% 32%", accentMuted: "140 30% 93%",
      success: "159 59% 30%", successMuted: "159 40% 93%",
      warning: "38 85% 48%", warningMuted: "38 60% 92%",
      destructive: "347 44% 51%", destructiveMuted: "347 40% 92%",
      gradients: {
        primary: "linear-gradient(135deg, hsl(159 59% 30%), hsl(168 55% 35%))",
        success: "linear-gradient(135deg, hsl(159 59% 30%), hsl(140 50% 34%))",
        warning: "linear-gradient(135deg, hsl(38 85% 48%), hsl(25 80% 50%))",
        destructive: "linear-gradient(135deg, hsl(347 44% 51%), hsl(355 55% 50%))",
        secondary: "linear-gradient(135deg, hsl(180 45% 35%), hsl(200 45% 38%))",
        sunset: "linear-gradient(135deg, hsl(159 59% 30%) 0%, hsl(180 45% 35%) 50%, hsl(210 50% 40%) 100%)",
        ocean: "linear-gradient(135deg, hsl(159 59% 28%), hsl(185 55% 32%))",
      },
    },
    amber: {
      hue: 14, saturation: "54%", lightness: "53%",
      primary: "14 54% 53%", ring: "14 54% 53%",
      primaryMuted: "14 45% 93%", primaryGlow: "24 80% 55%",
      secondary: "34 60% 48%", secondaryMuted: "34 40% 93%",
      accent: "4 50% 50%", accentMuted: "4 40% 93%",
      success: "159 59% 30%", successMuted: "159 40% 93%",
      warning: "38 85% 48%", warningMuted: "38 60% 92%",
      destructive: "347 44% 51%", destructiveMuted: "347 40% 92%",
      gradients: {
        primary: "linear-gradient(135deg, hsl(14 54% 53%), hsl(28 65% 52%))",
        success: "linear-gradient(135deg, hsl(159 59% 30%), hsl(175 50% 35%))",
        warning: "linear-gradient(135deg, hsl(38 85% 48%), hsl(25 80% 50%))",
        destructive: "linear-gradient(135deg, hsl(347 44% 51%), hsl(355 55% 50%))",
        secondary: "linear-gradient(135deg, hsl(34 60% 48%), hsl(45 60% 50%))",
        sunset: "linear-gradient(135deg, hsl(14 54% 53%) 0%, hsl(34 60% 48%) 50%, hsl(50 65% 52%) 100%)",
        ocean: "linear-gradient(135deg, hsl(14 54% 48%), hsl(30 60% 48%))",
      },
    },
    blue: {
      hue: 210, saturation: "76%", lightness: "51%",
      primary: "210 76% 51%", ring: "210 76% 51%",
      primaryMuted: "210 50% 93%", primaryGlow: "200 85% 55%",
      secondary: "228 65% 55%", secondaryMuted: "228 40% 93%",
      accent: "192 70% 46%", accentMuted: "192 40% 93%",
      success: "159 59% 30%", successMuted: "159 40% 93%",
      warning: "38 85% 48%", warningMuted: "38 60% 92%",
      destructive: "347 44% 51%", destructiveMuted: "347 40% 92%",
      gradients: {
        primary: "linear-gradient(135deg, hsl(210 76% 51%), hsl(198 75% 50%))",
        success: "linear-gradient(135deg, hsl(159 59% 30%), hsl(180 50% 36%))",
        warning: "linear-gradient(135deg, hsl(38 85% 48%), hsl(25 80% 50%))",
        destructive: "linear-gradient(135deg, hsl(347 44% 51%), hsl(355 55% 50%))",
        secondary: "linear-gradient(135deg, hsl(228 65% 55%), hsl(245 60% 58%))",
        sunset: "linear-gradient(135deg, hsl(210 76% 51%) 0%, hsl(228 65% 55%) 50%, hsl(250 60% 58%) 100%)",
        ocean: "linear-gradient(135deg, hsl(198 75% 48%), hsl(215 75% 50%))",
      },
    },
    rose: {
      hue: 347, saturation: "44%", lightness: "51%",
      primary: "347 44% 51%", ring: "347 44% 51%",
      primaryMuted: "347 40% 93%", primaryGlow: "355 60% 60%",
      secondary: "14 50% 50%", secondaryMuted: "14 35% 93%",
      accent: "330 45% 50%", accentMuted: "330 35% 93%",
      success: "159 59% 30%", successMuted: "159 40% 93%",
      warning: "38 85% 48%", warningMuted: "38 60% 92%",
      destructive: "347 44% 51%", destructiveMuted: "347 40% 92%",
      gradients: {
        primary: "linear-gradient(135deg, hsl(347 44% 51%), hsl(358 50% 54%))",
        success: "linear-gradient(135deg, hsl(159 59% 30%), hsl(175 50% 35%))",
        warning: "linear-gradient(135deg, hsl(38 85% 48%), hsl(25 80% 50%))",
        destructive: "linear-gradient(135deg, hsl(347 44% 51%), hsl(355 55% 50%))",
        secondary: "linear-gradient(135deg, hsl(14 50% 50%), hsl(25 50% 52%))",
        sunset: "linear-gradient(135deg, hsl(347 44% 51%) 0%, hsl(5 50% 52%) 50%, hsl(25 55% 52%) 100%)",
        ocean: "linear-gradient(135deg, hsl(340 45% 48%), hsl(358 48% 52%))",
      },
    },
    violet: {
      hue: 248, saturation: "75%", lightness: "59%",
      primary: "248 75% 59%", ring: "248 75% 59%",
      primaryMuted: "248 50% 94%", primaryGlow: "255 85% 65%",
      secondary: "270 65% 55%", secondaryMuted: "270 40% 94%",
      accent: "230 70% 55%", accentMuted: "230 40% 94%",
      success: "159 59% 30%", successMuted: "159 40% 93%",
      warning: "38 85% 48%", warningMuted: "38 60% 92%",
      destructive: "347 44% 51%", destructiveMuted: "347 40% 92%",
      gradients: {
        primary: "linear-gradient(135deg, hsl(248 75% 59%), hsl(260 75% 62%))",
        success: "linear-gradient(135deg, hsl(159 59% 30%), hsl(180 50% 36%))",
        warning: "linear-gradient(135deg, hsl(38 85% 48%), hsl(25 80% 50%))",
        destructive: "linear-gradient(135deg, hsl(347 44% 51%), hsl(355 55% 50%))",
        secondary: "linear-gradient(135deg, hsl(270 65% 55%), hsl(290 60% 58%))",
        sunset: "linear-gradient(135deg, hsl(248 75% 59%) 0%, hsl(270 65% 55%) 50%, hsl(300 60% 58%) 100%)",
        ocean: "linear-gradient(135deg, hsl(235 75% 55%), hsl(255 75% 60%))",
      },
    },
  },
  dark: {
    emerald: {
      hue: 158, saturation: "64%", lightness: "52%",
      primary: "158 64% 52%", ring: "158 64% 52%",
      primaryMuted: "158 35% 15%", primaryGlow: "158 64% 60%",
      secondary: "180 50% 50%", secondaryMuted: "180 30% 15%",
      accent: "140 55% 52%", accentMuted: "140 30% 15%",
      success: "158 64% 52%", successMuted: "158 35% 15%",
      warning: "38 92% 50%", warningMuted: "38 40% 15%",
      destructive: "351 95% 71%", destructiveMuted: "351 40% 16%",
      gradients: {
        primary: "linear-gradient(135deg, hsl(158 64% 52%), hsl(168 60% 55%))",
        success: "linear-gradient(135deg, hsl(158 64% 52%), hsl(140 60% 54%))",
        warning: "linear-gradient(135deg, hsl(38 92% 50%), hsl(28 90% 52%))",
        destructive: "linear-gradient(135deg, hsl(351 95% 71%), hsl(5 85% 65%))",
        secondary: "linear-gradient(135deg, hsl(180 50% 50%), hsl(200 50% 54%))",
        sunset: "linear-gradient(135deg, hsl(158 64% 52%) 0%, hsl(180 50% 50%) 50%, hsl(210 60% 55%) 100%)",
        ocean: "linear-gradient(135deg, hsl(158 64% 48%), hsl(185 60% 52%))",
      },
    },
    amber: {
      hue: 38, saturation: "92%", lightness: "50%",
      primary: "38 92% 50%", ring: "38 92% 50%",
      primaryMuted: "38 40% 16%", primaryGlow: "45 95% 55%",
      secondary: "20 80% 52%", secondaryMuted: "20 40% 15%",
      accent: "50 85% 48%", accentMuted: "50 40% 15%",
      success: "158 64% 52%", successMuted: "158 35% 15%",
      warning: "38 92% 50%", warningMuted: "38 40% 15%",
      destructive: "351 95% 71%", destructiveMuted: "351 40% 16%",
      gradients: {
        primary: "linear-gradient(135deg, hsl(38 92% 50%), hsl(25 85% 52%))",
        success: "linear-gradient(135deg, hsl(158 64% 52%), hsl(175 60% 50%))",
        warning: "linear-gradient(135deg, hsl(38 92% 50%), hsl(20 85% 52%))",
        destructive: "linear-gradient(135deg, hsl(351 95% 71%), hsl(5 85% 65%))",
        secondary: "linear-gradient(135deg, hsl(20 80% 52%), hsl(35 80% 52%))",
        sunset: "linear-gradient(135deg, hsl(38 92% 50%) 0%, hsl(20 80% 52%) 50%, hsl(5 75% 55%) 100%)",
        ocean: "linear-gradient(135deg, hsl(30 85% 48%), hsl(45 80% 50%))",
      },
    },
    blue: {
      hue: 213, saturation: "94%", lightness: "68%",
      primary: "213 94% 68%", ring: "213 94% 68%",
      primaryMuted: "213 50% 16%", primaryGlow: "205 95% 70%",
      secondary: "230 80% 72%", secondaryMuted: "230 40% 16%",
      accent: "195 85% 65%", accentMuted: "195 40% 15%",
      success: "158 64% 52%", successMuted: "158 35% 15%",
      warning: "38 92% 50%", warningMuted: "38 40% 15%",
      destructive: "351 95% 71%", destructiveMuted: "351 40% 16%",
      gradients: {
        primary: "linear-gradient(135deg, hsl(213 94% 68%), hsl(200 90% 68%))",
        success: "linear-gradient(135deg, hsl(158 64% 52%), hsl(180 60% 55%))",
        warning: "linear-gradient(135deg, hsl(38 92% 50%), hsl(25 85% 52%))",
        destructive: "linear-gradient(135deg, hsl(351 95% 71%), hsl(5 85% 65%))",
        secondary: "linear-gradient(135deg, hsl(230 80% 72%), hsl(250 75% 75%))",
        sunset: "linear-gradient(135deg, hsl(213 94% 68%) 0%, hsl(230 80% 70%) 50%, hsl(255 75% 75%) 100%)",
        ocean: "linear-gradient(135deg, hsl(200 90% 65%), hsl(220 90% 68%))",
      },
    },
    rose: {
      hue: 351, saturation: "95%", lightness: "71%",
      primary: "351 95% 71%", ring: "351 95% 71%",
      primaryMuted: "351 45% 16%", primaryGlow: "355 100% 75%",
      secondary: "15 80% 68%", secondaryMuted: "15 40% 16%",
      accent: "335 85% 70%", accentMuted: "335 40% 15%",
      success: "158 64% 52%", successMuted: "158 35% 15%",
      warning: "38 92% 50%", warningMuted: "38 40% 15%",
      destructive: "351 95% 71%", destructiveMuted: "351 40% 16%",
      gradients: {
        primary: "linear-gradient(135deg, hsl(351 95% 71%), hsl(5 90% 72%))",
        success: "linear-gradient(135deg, hsl(158 64% 52%), hsl(180 60% 55%))",
        warning: "linear-gradient(135deg, hsl(38 92% 50%), hsl(25 85% 52%))",
        destructive: "linear-gradient(135deg, hsl(351 95% 71%), hsl(5 85% 65%))",
        secondary: "linear-gradient(135deg, hsl(15 80% 68%), hsl(30 80% 68%))",
        sunset: "linear-gradient(135deg, hsl(351 95% 71%) 0%, hsl(10 85% 70%) 50%, hsl(35 85% 70%) 100%)",
        ocean: "linear-gradient(135deg, hsl(340 90% 68%), hsl(355 90% 70%))",
      },
    },
    violet: {
      hue: 255, saturation: "92%", lightness: "76%",
      primary: "255 92% 76%", ring: "255 92% 76%",
      primaryMuted: "255 45% 18%", primaryGlow: "265 95% 80%",
      secondary: "275 80% 75%", secondaryMuted: "275 40% 16%",
      accent: "235 85% 72%", accentMuted: "235 40% 16%",
      success: "158 64% 52%", successMuted: "158 35% 15%",
      warning: "38 92% 50%", warningMuted: "38 40% 15%",
      destructive: "351 95% 71%", destructiveMuted: "351 40% 16%",
      gradients: {
        primary: "linear-gradient(135deg, hsl(255 92% 76%), hsl(270 85% 78%))",
        success: "linear-gradient(135deg, hsl(158 64% 52%), hsl(180 60% 55%))",
        warning: "linear-gradient(135deg, hsl(38 92% 50%), hsl(25 85% 52%))",
        destructive: "linear-gradient(135deg, hsl(351 95% 71%), hsl(5 85% 65%))",
        secondary: "linear-gradient(135deg, hsl(275 80% 75%), hsl(295 75% 78%))",
        sunset: "linear-gradient(135deg, hsl(255 92% 76%) 0%, hsl(275 80% 72%) 50%, hsl(300 75% 75%) 100%)",
        ocean: "linear-gradient(135deg, hsl(245 85% 72%), hsl(265 85% 75%))",
      },
    },
  },
};

export function getAccentPalette(
  theme: "light" | "dark" = "light",
  color: AccentColor = "emerald"
): AccentPalette {
  const effectiveTheme = theme === "dark" ? "dark" : "light";
  return (
    ACCENT_PALETTES_V2[effectiveTheme]?.[color] ??
    ACCENT_PALETTES_V2[effectiveTheme]?.emerald ??
    ACCENT_PALETTES_V2.light.emerald
  );
}
