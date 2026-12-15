// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import * as simulation from "../src/mountain";

const q = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const click = (id: string) => q(id).click();
const key = (key: string, type = "keydown") =>
  document.body.dispatchEvent(
    new KeyboardEvent(type, { key, bubbles: true, cancelable: true }),
  );

test("mountain pace pauses after a tab change and records a finish without changing classic records", async () => {
  document.body.innerHTML = "<nav data-kata-arcade-nav>Arcade</nav>";
  localStorage.clear();
  const classic = "unrelated classic save";
  localStorage.setItem("afterglow-ridge-v1", classic);
  localStorage.setItem("afterglow-mountain-v2-best", "42");
  let frame: FrameRequestCallback | undefined;
  const ink = new Proxy(
    {
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      measureText: () => ({ width: 30 }),
    } as Record<string, unknown>,
    {
      get: (target, k) =>
        Reflect.has(target, k) ? Reflect.get(target, k) : () => {},
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => ink as never,
  );
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => {
    frame = f;
    return 1;
  });
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  try {
    // @ts-expect-error Vite loads this script as a side-effect entry; it exports no TypeScript module bindings.
    await import("../src/entry");
    await vi.dynamicImportSettled();
    expect(
      document.querySelector("header [data-kata-arcade-nav]"),
    ).not.toBeNull();
    expect(key("ArrowLeft")).toBe(true);
    expect(key("p")).toBe(false);
    window.dispatchEvent(new Event("blur"));
    const visibility = new Event("visibilitychange");
    document.dispatchEvent(visibility);
    expect(q("panel").textContent).toContain("Make your line");
    click("start");
    let now = performance.now();
    const next = () => frame?.((now += 50));
    key("w");
    for (let i = 0; i < 20; i++) next();
    key("w", "keyup");
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(q("panel").textContent).toContain("Run paused");
    const paused = q("stats").textContent;
    next();
    expect(q("stats").textContent).toBe(paused);
    hidden.mockReturnValue(false);
    click("resume");
    expect(q("panel").hidden).toBe(true);
    const input = document.createElement("input");
    document.body.append(input);
    expect(
      input.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "p",
          bubbles: true,
          cancelable: true,
        }),
      ),
    ).toBe(true);
    expect(q("panel").hidden).toBe(true);
    for (const invalid of ["F1", "@"]) expect(key(invalid)).toBe(true);
    for (const k of ["ArrowLeft", "ArrowDown", "Q", "n"]) {
      expect(key(k)).toBe(false);
      key(k, "keyup");
    }
    key(" ");
    for (let i = 0; i < 10; i++) next();
    key(" ", "keyup");
    for (let i = 0; i < 2400 && q("panel").hidden; i++) next();
    expect(q("panel").hidden).toBe(false);
    expect(q("panel").textContent).toMatch(
      /Play again|Ride again|Another run|Retry|Restart/i,
    );
    expect(
      Number(localStorage.getItem("afterglow-mountain-v2-best")),
    ).toBeGreaterThanOrEqual(42);
    expect(localStorage.getItem("afterglow-ridge-v1")).toBe(classic);
    key("r");
    expect(q("panel").hidden).toBe(true);
    window.dispatchEvent(new Event("blur"));
    expect(q("panel").textContent).toContain("Run paused");
    expect(key("ArrowRight")).toBe(true);
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "r", repeat: true, bubbles: true }));
    expect(q("panel").hidden).toBe(false);
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "p", repeat: true, bubbles: true }));
    expect(q("panel").hidden).toBe(false);
    expect(key("Escape")).toBe(false);
    expect(q("panel").hidden).toBe(true);
    expect(key("p")).toBe(false);
    expect(q("panel").hidden).toBe(false);

    const run = simulation.createMountain();
    Object.assign(run, {z: 45, rail: 0, ubers: 4, superTime: 10, boost: 30});
    const seeded = vi.spyOn(simulation, "createMountain").mockReturnValueOnce(run);
    click("restart");
    next();
    expect(q("stats").textContent).toContain("SUPER 4/9");
    expect(q("stats").querySelector("meter")?.value).toBe(100);
    expect(q("message").textContent).toContain("BALANCE");
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw Error("Quota denied");
    });
    Object.assign(run, {z: simulation.FINISH - .04, rail: -1, score: 1234, time: 40, rivalZ: simulation.FINISH});
    next();
    expect(q("panel").textContent).toContain("SAMPLE TARGET CLEARED");
    expect(q("panel").textContent).toContain("rival finished");
    expect(run.score).toBeGreaterThan(1234);
    expect(set).toHaveBeenCalledWith("afterglow-mountain-v2-best", String(run.score));
    expect(localStorage.getItem("afterglow-ridge-v1")).toBe(classic);
    seeded.mockRestore();
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
