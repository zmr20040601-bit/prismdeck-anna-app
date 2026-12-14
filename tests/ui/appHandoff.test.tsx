import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import { createStandaloneHost } from "../../src/adapters/standaloneAdapter";
import { App } from "../../src/ui/App";

describe("PrismDeck UI handoff & zero-CU demo flow", () => {
  it("loads 7-slide interactive demo deck with zero LLM calls and shows non-destructive banner on runtime entry_payload", async () => {
    const host = createStandaloneHost({ locale: "en" });
    const llmCompleteSpy = vi.spyOn(host, "llmComplete");
    const llmStreamSpy = vi.spyOn(host, "llmStream");

    render(<App initialHost={host} />);

    const demoBtn = await screen.findByRole("button", { name: /Load Interactive Demo/i });
    fireEvent.click(demoBtn);

    // Demo slide 1 title renders on canvas without calling LLM
    await waitFor(() => {
      expect(
        screen.getAllByText(/Guided AI Workflows Lifted Activation to 58%/i).length,
      ).toBeGreaterThan(0);
    });
    expect(llmCompleteSpy).not.toHaveBeenCalled();
    expect(llmStreamSpy).not.toHaveBeenCalled();

    // Emit host open_app_view payload while user is actively editing demo deck
    act(() => {
      host.emitEntryPayload({ topic: "2026 AI Agent Architecture" });
    });

    // Must display non-destructive banner, keep active slide intact, and spend 0 CU
    await waitFor(() => {
      expect(screen.getByText(/2026 AI Agent Architecture/i)).toBeTruthy();
    });
    expect(
      screen.getAllByText(/Guided AI Workflows Lifted Activation to 58%/i).length,
    ).toBeGreaterThan(0);
    expect(llmCompleteSpy).not.toHaveBeenCalled();
    expect(llmStreamSpy).not.toHaveBeenCalled();
  });
});
