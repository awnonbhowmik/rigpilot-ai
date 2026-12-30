import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    // Embedded PostgreSQL suites and the bounded optimizer compete for CPU.
    maxWorkers: 4,
    include: ["tests/{unit,integration}/**/*.test.{ts,tsx}"],
    coverage: {
      include: [
        "src/schemas/**/*.ts",
        "src/lib/catalog/*.ts",
        "src/lib/auth/{config,owner}.ts",
        "src/lib/compatibility/*.ts",
        "scripts/catalog/{normalize,pipeline,store}.ts",
        "src/lib/retailers/**/*.ts",
        "src/lib/security/**/*.ts",
        "src/lib/validation/**/*.ts",
      ],
      reporter: ["text", "html"],
    },
  },
});
