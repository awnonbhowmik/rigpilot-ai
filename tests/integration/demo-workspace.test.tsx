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

it("applies a validated credential-free requirements brief to the local compatibility report", async () => {
  const { ManualCompatibility } =
    await import("@/components/builder/manual-compatibility");
  render(
    <>
      <RequirementsForm />
      <ManualCompatibility />
    </>,
  );
  fireEvent.change(screen.getByLabelText("Budget (USD)"), {
    target: { value: "1000" },
  });
  fireEvent.change(screen.getByLabelText("Operating system"), {
    target: { value: "linux" },
  });
  fireEvent.change(screen.getByLabelText("What do you need this PC to do?"), {
    target: { value: "Linux workstation" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Preview build brief" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Apply brief to Manual Builder" }),
  );
  expect(
    screen.getByText("Build brief applied to the Manual Builder."),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Operating system and CPU architecture"),
  ).toBeInTheDocument();
  expect(screen.getByText("Incomplete or blocked")).toBeInTheDocument();
  localStorage.clear();
});
