import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";
// The full suite runs 17 jsdom workers at once; the 1 s default makes findBy* flaky under that load.
configure({ asyncUtilTimeout: 4000 });
afterEach(() => {
  if (typeof window !== "undefined") { cleanup(); localStorage.clear(); sessionStorage.clear(); }
  vi.restoreAllMocks();
});
if (typeof window !== "undefined") {
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
}
