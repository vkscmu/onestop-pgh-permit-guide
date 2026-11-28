import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { PermitNeedLink, PERMIT_NEED_URL } from "../src/components/permit-need-link";

it("offers the official exemption page without losing the resident's draft", () => {
  render(<PermitNeedLink />);
  const link = screen.getByRole("link", { name: /Work Not Requiring a Permit/ });
  expect(link).toHaveAttribute("href", PERMIT_NEED_URL);
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
  expect(screen.getByText(/Some work still needs zoning or other approvals/)).toBeInTheDocument();
});
