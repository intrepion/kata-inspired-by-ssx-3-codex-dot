// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import markup from "../index.html?raw";
import * as game from "../src/game";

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
      unlocked: 1,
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
    expect(course(2).disabled).toBe(true);
    expect(course(2).textContent).toContain("EARN THE PREVIOUS MEDAL");
    course(2).dispatchEvent(new MouseEvent("click"));
    expect(q("hud").hidden).toBe(true);
    expect(key("r")).toBe(true);
    click("pause");
    click("retry");
    document.querySelector<HTMLButtonElement>('[data-action="grab"]')!.click();
    window.dispatchEvent(new Event("blur"));
    click("resume");
    expect(q("overlay").hidden).toBe(true);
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
    click("motion");
    expect(q("motion").getAttribute("aria-pressed")).toBe("false");
    click("sound");
    expect(q("sound").textContent).toBe("Sound off");
    click("sound");
    course(0).click();
    expect(q("hud").hidden).toBe(false);
    expect(q("course-label").textContent).toBe("Blue Hour");
    let now = performance.now();
    const next = () => frame?.((now += 50));
    const finish = () => {
      for (let i = 0; i < 2400 && q("overlay").hidden; i++) next();
      expect(q("overlay").hidden).toBe(false);
    };
    const baseRun = game.createRun;
    const nearFinish = (i: number, score: number, time: number) => {
      const run = baseRun(i);
      Object.assign(run, {distance: game.courses[i].length - .04, score, time});
      return vi.spyOn(game, "createRun").mockReturnValueOnce(run);
    };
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
    expect(key("ArrowRight")).toBe(false);
    for (let i = 0; i < 3; i++) next();
    key("ArrowRight", "keyup");
    pointer("pointerdown");
    expect(held.classList.contains("active")).toBe(true);
    const visibility = vi
      .spyOn(document, "hidden", "get")
      .mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(q("result-title").textContent).toBe("On the ridge.");
    expect(held.classList.contains("active")).toBe(false);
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
    // Frame-driven collision feedback uses the actual engine transition.
    const falling = baseRun(0);
    Object.assign(falling, {height: .05, vy: -.5, trickTimeRemaining: .4});
    const unsafe = vi.spyOn(game, "createRun").mockReturnValueOnce(falling);
    course(0).click();
    next();
    expect(q("chain").textContent).toContain("SETTLING");
    for (let i = 0; i < 4; i++) next();
    expect(q("announcer").textContent).toContain("Wipeout");
    expect(falling.wipeouts).toBe(1);
    unsafe.mockRestore();
    click("return");

    // Exercise the finish-time and score presentation without requiring a lengthy ride.
    let settle = nearFinish(0, 0, 66);
    course(0).click();
    finish();
    expect(q("result-copy").textContent).toContain("within 65s.");
    settle.mockRestore();
    click("return");
    settle = nearFinish(1, 0, 30);
    course(1).click();
    finish();
    expect(q("result-title").textContent).toBe("Another line awaits.");
    expect(q("result-copy").textContent).toContain("900 banked points");
    settle.mockRestore();
    click("return");
    settle = nearFinish(1, 950, 30);
    course(1).click();
    finish();
    settle.mockRestore();
    click("return");
    expect(course(2).disabled).toBe(false);
    settle = nearFinish(2, 1500, 30);
    course(2).click();
    finish();
    expect(q("result-copy").textContent).toContain("All three ridges complete");
    settle.mockRestore();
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

test.each(["empty", "blocked"] as const)("classic opens a fresh circuit with %s storage", async (storage) => {
  document.body.innerHTML = new DOMParser().parseFromString(markup, "text/html").body.innerHTML;
  localStorage.clear();
  if (storage === "blocked") vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new DOMException("Storage is unavailable", "SecurityError");
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({} as CanvasRenderingContext2D);
  vi.stubGlobal("matchMedia", () => ({matches: false}));
  vi.stubGlobal("requestAnimationFrame", () => 1);
  try {
    vi.resetModules();
    await import("../src/main");
    const buttons = [...document.querySelectorAll<HTMLButtonElement>("[data-course]")];
    expect(buttons.map(button => button.disabled)).toEqual([false, true, true]);
    buttons[0].click();
    expect(q("course-label").textContent).toBe("Blue Hour");
    expect(q("hud").hidden).toBe(false);
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
