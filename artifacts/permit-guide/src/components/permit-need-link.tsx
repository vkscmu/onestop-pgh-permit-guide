export const PERMIT_NEED_URL = "https://www.pittsburghpa.gov/Business-Development/Permits-Licenses-and-Inspections/OneStopPGH-Permit-Center/Work-Not-Requiring-a-Permit";

export function PermitNeedLink() {
  return (
    <p className="shrink-0 border-b border-sidebar-border px-5 py-3 text-[12px] text-sidebar-foreground/80">
      Not sure you need this permit?{" "}
      <a href={PERMIT_NEED_URL} target="_blank" rel="noopener noreferrer"
        className="underline underline-offset-2 hover:text-sidebar-primary" data-testid="link-permit-exemptions">
        Check the City’s Work Not Requiring a Permit page (opens in a new tab)
      </a>. Some work still needs zoning or other approvals.
    </p>
  );
}
