import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    coverage: {
      enabled: process.env.GITHUB_EVENT_NAME === "pull_request",
      provider: "istanbul",
      include: ["src/**/*.{ts,js}"],
      exclude: ["src/vendor/**", "src/**/*.d.ts", "src/**/*.test.ts"],
      reporter: ["text-summary"],
    },
  },
});
