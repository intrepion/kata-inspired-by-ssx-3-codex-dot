import { expect, test, vi } from "vitest";
import { createRun } from "../src/game";
import { render } from "../src/render";

test("preview and active circuit draw speed cues only for a fast, non-calm ride", () => {
  const lines = vi.fn();
  const rotate = vi.fn();
  const context = new Proxy({
    createLinearGradient: () => ({addColorStop() {}}),
    createRadialGradient: () => ({addColorStop() {}}),
    lineTo: lines,
    rotate,
  }, {
    get: (target, key) => Reflect.has(target, key) ? Reflect.get(target, key) : () => {},
  }) as unknown as CanvasRenderingContext2D;

  render(context, 800, 500, null, 1, false);
  expect(lines).toHaveBeenCalled();
  const run = createRun(1);
  Object.assign(run, {speed: 38, height: 2, vx: .7, trickTimeRemaining: .5, tricks: ["spin"]});
  lines.mockClear();
  render(context, 800, 500, run, 1, false);
  const energetic = lines.mock.calls.length;
  expect(rotate).toHaveBeenLastCalledWith(.5 * 9 + .7 * .28);
  lines.mockClear();
  render(context, 800, 500, run, 1, true);
  expect(energetic - lines.mock.calls.length).toBe(12);

  run.tricks = ["grab"];
  run.recovery = .6;
  render(context, 800, 500, run, 1, true);
  expect(lines).toHaveBeenCalledWith(23, -20);
  expect(rotate).toHaveBeenLastCalledWith(.7 * .28 + Math.sin(30) * .6);
});

test("mountain view draws a distinct held grab and a recovery tint", async () => {
  const {createMountain} = await import("../src/mountain");
  const {renderMountain} = await import("../src/mountain-render");
  const stroke = vi.fn();
  const context = new Proxy({
    createLinearGradient: () => ({addColorStop() {}}),
    stroke,
    strokeStyle: "",
  }, {
    get: (target, key) => Reflect.has(target, key) ? Reflect.get(target, key) : () => {},
  }) as unknown as CanvasRenderingContext2D;
  stroke.mockImplementation(() => {
    painted.push(context.strokeStyle);
  });
  const painted: (string | CanvasGradient | CanvasPattern)[] = [];
  const run = createMountain();
  Object.assign(run, {x: 3, y: 8, air: true, grabRelease: 0, spin: .5});
  renderMountain(context, 800, 500, run);
  const grabbing = painted.filter(color => color === "#ed835b").length;
  painted.length = 0;
  run.grabRelease = 1;
  renderMountain(context, 800, 500, run);
  expect(grabbing - painted.filter(color => color === "#ed835b").length).toBe(1);
  painted.length = 0;
  run.recovery = .5;
  renderMountain(context, 800, 500, run);
  expect(painted).toContain("#ffdddd");
  expect(painted).not.toContain("#ed835b");
});
