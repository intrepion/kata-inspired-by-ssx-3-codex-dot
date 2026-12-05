// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import markup from "../index.html?raw";

const q = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const click = (id: string) => q(id).click();
const key = (key: string, type = "keydown") =>
  document.body.dispatchEvent(
    new KeyboardEvent(type, { key, bubbles: true, cancelable: true }),
  );

test("classic ride pauses on focus loss, records a completed run and recovers from blocked saves", async () => {
  document.body.innerHTML = new DOMParser().parseFromString(
    markup,
    "text/html",
  ).body.innerHTML;
  localStorage.clear();
  localStorage.setItem(
    "afterglow-ridge-v1",
    JSON.stringify({
      version: 1,
      unlocked: 2,
      records: [{ score: 12, time: 38 }],
    }),
  );
  let frame: FrameRequestCallback | undefined;
  let paints = 0;
  const ink = new Proxy(
    {
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      setTransform: () => {
        paints++;
      },
      measureText: () => ({ width: 30 }),
    } as Record<string, unknown>,
    {
      get: (target, key) =>
        Reflect.has(target, key) ? Reflect.get(target, key) : () => {},
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => ink as never,
  );
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => {
    frame = f;
    return 1;
  });
  try {
    history.replaceState(null, "", "?mode=classic");
    // @ts-expect-error Vite loads this script as a side-effect entry; it exports no TypeScript module bindings.
    await import("../src/entry");
    await vi.dynamicImportSettled();
    const course = (i: number) =>
      document.querySelector<HTMLButtonElement>(`[data-course="${i}"]`)!;
    expect(course(1).disabled).toBe(false);
    expect(course(0).textContent).toMatch(/BEST 12 PTS/);
    click("sound");
    expect(q("sound").textContent).toContain("Audio unavailable");
    const played = vi.fn();
    vi.stubGlobal(
      "AudioContext",
      class {
        currentTime = 1;
        destination = {};
        resume() {
          return Promise.resolve();
        }
        createOscillator() {
          return {
            frequency: {
              setValueAtTime: vi.fn(),
              exponentialRampToValueAtTime: vi.fn(),
            },
            connect() {
              return this;
            },
            start: played,
            stop: vi.fn(),
          };
        }
        createGain() {
          return {
            gain: {
              setValueAtTime: vi.fn(),
              exponentialRampToValueAtTime: vi.fn(),
            },
            connect: vi.fn(),
          };
        }
      },
    );
    click("sound");
    expect(q("sound").textContent).toContain("Sound on");
    expect(played).toHaveBeenCalledOnce();
    click("motion");
    expect(q("motion").getAttribute("aria-pressed")).toBe("true");
    course(0).click();
    expect(q("hud").hidden).toBe(false);
    expect(q("course-label").textContent).toBe("Blue Hour");
    let now = performance.now();
    const next = () => frame?.((now += 50));
    const held = document.querySelector<HTMLButtonElement>(
      '[data-hold="boost"]',
    )!;
    held.setPointerCapture = vi.fn();
    const pointer = (type: string) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, "pointerId", { value: 5 });
      held.dispatchEvent(event);
    };
    pointer("pointerdown");
    expect(held.classList.contains("active")).toBe(true);
    pointer("pointercancel");
    expect(held.classList.contains("active")).toBe(false);
    document.querySelector<HTMLButtonElement>('[data-action="grab"]')!.click();
    q("pause").dispatchEvent(
      new KeyboardEvent("keydown", {
        key: " ",
        bubbles: true,
        cancelable: true,
      }),
    );
    key("ArrowRight");
    for (let i = 0; i < 3; i++) next();
    key("ArrowRight", "keyup");
    const visibility = vi
      .spyOn(document, "hidden", "get")
      .mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(q("result-title").textContent).toBe("On the ridge.");
    pointer("pointerdown");
    expect(held.classList.contains("active")).toBe(false);
    visibility.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(q("resume")).toBe(document.activeElement);
    const paused = q("time").textContent;
    next();
    expect(q("time").textContent).toBe(paused);
    click("resume");
    expect(q("overlay").hidden).toBe(true);
    window.dispatchEvent(new Event("blur"));
    expect(q("overlay").hidden).toBe(false);
    click("resume");
    document.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "p",
        repeat: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(q("overlay").hidden).toBe(true);
    key("Shift");
    next();
    key("Shift", "keyup");
    key(" ");
    key(" ", "keyup");
    key("x");
    key("x", "keyup");
    for (let i = 0; i < 2400 && q("overlay").hidden; i++) next();
    expect(q("overlay").hidden).toBe(false);
    expect(q("resume").hidden).toBe(true);
    expect(q("result-stats").textContent).toMatch(/pts.*wipeouts/);
    expect(
      JSON.parse(localStorage.getItem("afterglow-ridge-v1")!),
    ).toHaveProperty("unlocked");
    expect(paints).toBeGreaterThan(20);
    click("retry");
    expect(q("overlay").hidden).toBe(true);
    const unavailable = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw Error("Quota denied");
      });
    for (let i = 0; i < 2400 && q("overlay").hidden; i++) next();
    expect(q("result-stats").textContent).toContain("Save unavailable");
    unavailable.mockRestore();
    click("return");
    course(2).click();
    expect(q("course-label").textContent).toBe("Aurora Traverse");
    next();
    key("p");
    expect(q("overlay").hidden).toBe(false);
    key("r");
    expect(q("overlay").hidden).toBe(true);
    next();
    click("home");
    expect(q("menu").hidden).toBe(false);
    expect(q("hud").hidden).toBe(true);
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
