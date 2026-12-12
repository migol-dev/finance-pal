import { render, screen } from "@testing-library/react";
import { describe, it, expect, beforeEach } from "vitest";
import { BrandLogo } from "@/components/app/BrandLogo";
import { SplashScreen } from "@/components/app/SplashScreen";
import { useFinance } from "@/store/finance-store";

describe("V2 BrandLogo and SplashScreen Components", () => {
  beforeEach(() => {
    useFinance.getState().resetAll();
  });

  describe("BrandLogo", () => {
    it("renders vector SVG isotipo with optional text and subtitle", () => {
      const { container } = render(<BrandLogo withText subtitle="Mi resumen" />);
      expect(container.querySelector("svg")).toBeTruthy();
      expect(container.querySelector("img")).toBeNull();
      expect(screen.getByText("Finance Pal")).toBeTruthy();
      expect(screen.getByText("Mi resumen")).toBeTruthy();
    });
  });

  describe("SplashScreen", () => {
    it("renders animated monogram and subtitle", () => {
      render(<SplashScreen />);
      expect(screen.getByText("Finance Pal")).toBeTruthy();
      expect(screen.getByText("Tu compañero financiero")).toBeTruthy();
    });
  });
});
