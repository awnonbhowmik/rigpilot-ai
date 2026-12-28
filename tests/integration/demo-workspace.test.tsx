// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { RequirementsForm } from "@/components/builder/requirements-form";
import { GET } from "@/app/api/health/route";

afterEach(cleanup);

it("creates a demo brief from validated entries", () => {
  render(<RequirementsForm />);
  fireEvent.change(screen.getByLabelText("Budget (USD)"), {
    target: { value: "1450.50" },
  });
  fireEvent.change(screen.getByLabelText("Operating system"), {
    target: { value: "linux" },
  });
  fireEvent.change(screen.getByLabelText("What do you need this PC to do?"), {
    target: { value: "Build software locally" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Preview build brief" }));
  expect(screen.getByText("$1,450.50")).toBeInTheDocument();
  expect(screen.getByText("Demo preview")).toBeInTheDocument();
});

it("provides a credential-free health response without caching", async () => {
  const response = GET();
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual({
    status: "ok",
    mode: "demonstration",
  });
});
