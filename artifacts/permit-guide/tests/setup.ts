import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
afterEach(() => {
  if (typeof window !== "undefined") { cleanup(); localStorage.clear(); sessionStorage.clear(); }
  vi.restoreAllMocks();
});
if (typeof window !== "undefined") {
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
}
