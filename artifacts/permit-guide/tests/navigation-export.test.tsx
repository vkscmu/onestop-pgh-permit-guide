import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";

const { packets } = vi.hoisted(() => ({ packets: [] as unknown[] }));
vi.mock("@/components/reference-downloads", () => ({
  ReferenceDownloads: ({ packet, disabled }: { packet: unknown; disabled?: boolean }) => {
    packets.push(packet);
    return <div data-testid="reference-downloads" data-disabled={disabled ? "yes" : "no"} />;
  },
}));
vi.mock("@/lib/reference-export", () => ({
  buildFenceReference: (d: unknown) => ({ kind: "fence", d }),
  buildEzReference: (t: string, d: unknown) => ({ kind: "ez", t, d }),
  buildRowReference: (d: unknown, _docs: unknown, o: unknown) => ({ kind: "row", d, o }),
}));
vi.mock("@workspace/replit-auth-web", () => ({ useAuth: () => ({ isLoading: false, user: null }) }));
vi.mock("@workspace/api-client-react", () => ({ askEzGuide: vi.fn(), askFenceGuide: vi.fn(), useLookupLocation: () => ({ mutateAsync: vi.fn() }) }));

import Landing from "../src/pages/landing";
import { SimulatorSwitcher } from "../src/components/simulator-switcher";
import EzPage from "../src/pages/ez";

const at = (path: string, ui: React.ReactNode) => render(<Router hook={memoryLocation({ path }).hook}>{ui}</Router>);

describe("landing and navigation", () => {
  it("offers generic EZ Building alongside the other simulator choices", () => {
    at("/", <Landing />);
    expect(screen.getByTestId("link-landing-fence").getAttribute("href")).toBe("/ez-building");
    expect(screen.getByTestId("link-landing-fence")).toHaveTextContent("EZ Building");
    expect(screen.getByTestId("link-landing-fence")).not.toHaveTextContent("EZ Building / EZ Permit");
    expect(screen.getByTestId("link-landing-mechanical").querySelector(".lucide-cog")).not.toBeNull();
    expect(screen.getByTestId("link-landing-standard-mechanical").querySelector(".lucide-cog")).not.toBeNull();
    expect(screen.queryByText("Residential fence")).not.toBeInTheDocument();
    expect(screen.getByTestId("link-landing-row").getAttribute("href")).toBe("/right-of-way");
    expect(screen.getByTestId("link-landing-mechanical").getAttribute("href")).toBe("/ez-mechanical");
    expect(screen.getByTestId("link-landing-electrical").getAttribute("href")).toBe("/ez-electrical");
    expect(screen.getByTestId("text-landing-boundaries").textContent).toMatch(/No permit is submitted/i);
    expect(document.body.textContent).not.toMatch(/compatible|auto-import/i);
  });
  it("switcher links to generic EZ Building from an old fence bookmark", () => {
    at("/fence", <SimulatorSwitcher current="fence" />);
    expect(screen.getByTestId("link-sim-home").getAttribute("href")).toBe("/");
    expect(screen.getByTestId("link-sim-fence").getAttribute("href")).toBe("/ez-building");
    expect(screen.getByTestId("link-sim-fence")).toHaveTextContent("EZ Building");
  });
});

describe("EZ export at License Selection", () => {
  it("shows practice handoff on the last captured step without unlocking Finish", async () => {
    localStorage.clear();
    at("/ez-electrical", <EzPage trade="electrical" />);
    expect(screen.queryByTestId("panel-ez-export")).toBeNull();
    fireEvent.click(screen.getByTestId("tab-ez-finish"));
    expect(await screen.findByTestId("panel-ez-export")).toBeTruthy();
    expect(screen.getByTestId("text-ez-gate")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("License Selection");
    expect(screen.getByTestId("reference-downloads").dataset.disabled).toBe("no");
    expect(packets.at(-1)).toMatchObject({ kind: "ez", t: "electrical" });
  });
});
