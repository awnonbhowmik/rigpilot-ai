import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/{unit,integration}/**/*.test.{ts,tsx}"],
    coverage: {
      include: [
        "src/schemas/**/*.ts",
        "src/lib/retailers/**/*.ts",
        "src/lib/security/**/*.ts",
        "src/lib/validation/**/*.ts",
      ],
      reporter: ["text", "html"],
    },
  },
});
