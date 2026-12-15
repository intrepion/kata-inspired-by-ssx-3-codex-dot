// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { createMountain, FINISH } from "../src/mountain";
import { createMountainThree } from "../src/mountain-three";

type Vec = { x: number; y: number; z: number };
type SceneObject = {
  type: string;
  position: Vec;
  rotation: Vec;
  children: SceneObject[];
};
const boundary = vi.hoisted(() => ({
  render: vi.fn(),
  setSize: vi.fn(),
  setPixelRatio: vi.fn(),
  dispose: vi.fn(),
  fail: false,
}));
vi.mock("../src/vendor/three/three.module.min.js", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  WebGLRenderer: class {
    constructor() {
      if (boundary.fail) throw Error("GPU unavailable");
    }
    render = boundary.render;
    setSize = boundary.setSize;
    setPixelRatio = boundary.setPixelRatio;
    dispose = boundary.dispose;
  },
}));

test("the optional 3D view builds actual Three geometry and follows ground and air poses", () => {
  const view = createMountainThree(document.createElement("canvas"));
  const run = createMountain();
  view.render(run, 800, 400);
  expect(boundary.setPixelRatio).toHaveBeenCalledWith(1);
  expect(boundary.setSize).toHaveBeenLastCalledWith(800, 400, false);
  const [scene, camera] = boundary.render.mock.lastCall as unknown as [
    { children: SceneObject[] },
    { aspect: number; position: Vec },
  ];
  expect(camera.aspect).toBe(2);
  expect(
    scene.children.some(
      (item) => item.type === "Mesh" && item.position.z === FINISH,
    ),
  ).toBe(true);
  const riders = scene.children.filter((item) => item.type === "Group");
  expect(riders).toHaveLength(2);
  expect(riders[0].rotation.x).toBe(0);
  run.x = 2;
  run.z = 40;
  run.air = true;
  run.flip = 0.7;
  run.spin = 0.4;
  view.render(run, 640, 480);
  expect(camera.aspect).toBeCloseTo(4 / 3);
  expect(riders[0].position.z).toBe(run.z);
  expect(riders[0].rotation.x).toBe(run.flip);
  expect(riders[0].rotation.y).toBeCloseTo(-run.heading - run.spin);
  view.dispose();
  expect(boundary.dispose).toHaveBeenCalledOnce();
});

test("the optional view only displays its route map during a ride and falls back if WebGL is unavailable", async () => {
  const renderer = new Proxy(
    {
      createLinearGradient: () => ({ addColorStop() {} }),
      measureText: () => ({ width: 20 }),
    } as Record<string, unknown>,
    {
      get: (target, key) =>
        Reflect.has(target, key) ? Reflect.get(target, key) : () => {},
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => renderer as never,
  );
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  let frame: FrameRequestCallback | undefined;
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => {
    frame = f;
    return 1;
  });
  try {
    history.replaceState(null, "", "?view=three");
    vi.resetModules();
    await import("../src/mountain-main");
    await vi.dynamicImportSettled();
    const canvases = document.querySelectorAll("canvas");
    expect(canvases).toHaveLength(3);
    expect(document.getElementById("world")!.style.display).toBe("none");
    const route = canvases[2];
    frame?.(performance.now() + 50);
    expect(route.style.display).toBe("none");
    document.getElementById("start")!.click();
    frame?.(performance.now() + 50);
    expect(route.style.display).toBe("block");
    expect(boundary.render).toHaveBeenCalled();
    boundary.fail = true;
    vi.resetModules();
    await import("../src/mountain-main");
    await vi.dynamicImportSettled();
    expect(document.getElementById("world-three")).toBeNull();
    expect(document.getElementById("world")!.style.display).not.toBe("none");
    expect(warning).toHaveBeenCalledWith(
      expect.stringContaining("3D view unavailable"),
      expect.any(Error),
    );
  } finally {
    boundary.fail = false;
    history.replaceState(null, "", "/");
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

test("optional 3D rendering falls back to a 1× scale without a reported pixel ratio", () => {
  vi.stubGlobal("devicePixelRatio", 0);
  try {
    const view = createMountainThree(document.createElement("canvas"));
    expect(boundary.setPixelRatio).toHaveBeenLastCalledWith(1);
    view.dispose();
  } finally {
    vi.unstubAllGlobals();
  }
});
