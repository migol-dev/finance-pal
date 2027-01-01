import { beforeEach, describe, expect, it } from "vitest";
import { resolveRouteDirection, useNavigationTransition } from "@/store/ui-navigation-store";

describe("directional swipe page transitions store", () => {
  beforeEach(() => {
    useNavigationTransition.setState({ direction: 0, source: "system", lastPath: null });
  });

  it("computes +1 when navigating forward and -1 when navigating backward across swipe routes", () => {
    expect(resolveRouteDirection("/", "/movimientos")).toBe(1);
    expect(resolveRouteDirection("/movimientos", "/presupuestos")).toBe(1);
    expect(resolveRouteDirection("/presupuestos", "/movimientos")).toBe(-1);
    expect(resolveRouteDirection("/movimientos", "/")).toBe(-1);
  });

  it("returns 0 for identical routes or non-swipe routes", () => {
    expect(resolveRouteDirection("/", "/")).toBe(0);
    expect(resolveRouteDirection("/", "/ajustes")).toBe(0);
    expect(resolveRouteDirection("/cuentas", "/metas")).toBe(0);
  });

  it("records navigation direction and source", () => {
    useNavigationTransition.getState().setPendingDirection(1, "swipe");
    expect(useNavigationTransition.getState().direction).toBe(1);
    expect(useNavigationTransition.getState().source).toBe("swipe");

    useNavigationTransition.getState().recordNavigation("/presupuestos", "/", "tap");
    expect(useNavigationTransition.getState().direction).toBe(-1);
    expect(useNavigationTransition.getState().source).toBe("tap");
    expect(useNavigationTransition.getState().lastPath).toBe("/");
  });
});
