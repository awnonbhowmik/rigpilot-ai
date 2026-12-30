// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { RequirementsForm } from "@/features/builder/requirements-form";
import { PartVisual } from "@/features/catalog/part-visual";
import { componentSchema } from "@/schemas/domain";
import { GET } from "@/app/api/health/route";
import { version } from "../../package.json";
import discovery from "../../public/catalog-data/discovery.json";

afterEach(cleanup);

it("uses the category illustration when a product photo fails to load", () => {
  const part = componentSchema.parse(discovery[0]);
  render(<PartVisual kind={part.kind} part={part} />);
  const image = screen.getByRole("img", {
    name: /^Exact product photo of AMD Ryzen 5 7600 processor/,
  });
  expect(image).toHaveAttribute("loading", "lazy");
  fireEvent.error(image);
  expect(
    screen.queryByRole("img", {
      name: /^Exact product photo of AMD Ryzen 5 7600 processor/,
    }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("img", { name: "Illustration of processor package" }),
  ).toHaveAttribute("src", "/hardware-images/figures/cpu.svg");
});

it("creates a rule-based brief from validated entries", () => {
  render(<RequirementsForm />);
  fireEvent.change(screen.getByLabelText("Budget (USD)"), {
    target: { value: "1450.50" },
  });
  fireEvent.change(screen.getByLabelText("What do you need this PC to do?"), {
    target: { value: "Write Java code on Ubuntu" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Interpret Requirements" }),
  );
  expect(screen.getByText("$1,450.50 maximum")).toBeInTheDocument();
  expect(
    screen.getByText("Rule-based interpretation", { selector: "span" }),
  ).toBeInTheDocument();
});

it("provides a credential-free health response without caching", async () => {
  const response = GET();
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual({
    status: "ok",
    mode: "demonstration",
    version,
    revision: null,
    builtAt: null,
  });
});

it("applies a validated credential-free requirements brief to the local compatibility report", async () => {
  const { ManualCompatibility } =
    await import("@/features/compatibility/manual-compatibility");
  render(
    <>
      <RequirementsForm />
      <ManualCompatibility />
    </>,
  );
  fireEvent.change(screen.getByLabelText("Budget (USD)"), {
    target: { value: "1000" },
  });
  fireEvent.change(screen.getByLabelText("What do you need this PC to do?"), {
    target: { value: "Linux workstation for software development" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Interpret Requirements" }),
  );
  fireEvent.click(
    screen.getByLabelText(
      "I reviewed the brief and any remaining uncertainties",
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Apply to Build" }));
  expect(
    screen.getByText("Build brief applied to the Manual Builder."),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Operating system and CPU architecture"),
  ).toBeInTheDocument();
  expect(screen.getByText("Incomplete or blocked")).toBeInTheDocument();
  localStorage.clear();
});
