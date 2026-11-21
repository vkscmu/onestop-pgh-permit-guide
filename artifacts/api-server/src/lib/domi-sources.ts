// Curated from the City's currently linked documents, not from search snippets.
// Publication dates are from document headings, never inferred from filenames.
export const domiSources = {
  checkedOn: "2026-11-20",
  applicant: {
    date: "2026-10-21",
    url: "https://www.pittsburghpa.gov/Business-Development/Mobility-and-Infrastructure/Right-of-Way-Management/Applicant-Guidance",
    facts: "DOMI recommends applying 3 to 4 weeks before work. This is a recommendation, not a mandatory deadline or approval guarantee.",
  },
  opening: {
    date: "October 2026",
    url: "https://www.pittsburghpa.gov/files/assets/city/v/1/domi/documents/policies-and-standards/opening-permit-information-sheet_oct2026.pdf",
    facts: "Opening covers excavation in street or sidewalk ROW. Contractor contact is needed if the applicant is not doing the work, including homeowners hiring someone. Contractors must be registered and maintain bond and insurance. Bond and insurance certificate are required at application, subject to the stated annual arrangements. A scaled 11 x 17 plan is required for multiple openings or more than 30 linear feet. Traffic obstruction description is required. MPT is optional at application but may be required for issuance if a travel or parking lane is blocked for 18 days or more. Applicant/worksite contacts, purpose, exact location, length, width, start/end dates and total roadway impacted for multiple openings are needed. Allow one week for review AFTER all information is verified complete; not a guaranteed approval.",
  },
  barricade: {
    date: "January 2025 (document heading; filename says 2026)",
    url: "https://www.pittsburghpa.gov/files/assets/city/v/3/domi/documents/row-applicant-guide/construction-staging-permit-barricade-information-sheet_2026.pdf",
    facts: "Barricade covers construction staging, not construction parking. Excavation inside barricades requires a separate Opening permit. Bond and insurance are required subject to annual arrangements; work zone diagram and traffic obstruction description are required. Site plan is optional. MPT is optional at application but may be required for issuance for a travel/parking lane blockage of 18 days or more. Daily hours and dimensions are needed. Allow 1 to 2 weeks review after complete information, not guaranteed approval.",
  },
  pole: {
    date: "January 2025 (document heading; filename says 2026)",
    url: "https://www.pittsburghpa.gov/files/assets/city/v/3/domi/documents/row-applicant-guide/pole-permit-information-sheet_2026.pdf",
    facts: "Pole covers installation, replacement or attachment to utility poles in ROW. Drawing showing number/type of assets required; scaled 11 x 17 plan for multiple poles. Bond required if excavation involved, with annual-bond exception; insurance required with annual-insurance exception. MPT optional at application, may be required for issuance for travel/parking lane blockage of 18 days or more. Allow up to 2 weeks review after complete information, not guaranteed approval.",
  },
  sidewalk: {
    date: "January 2026",
    url: "https://www.pittsburghpa.gov/files/assets/city/v/3/domi/documents/row-applicant-guide/sidewalk-repair-permit-information-sheet_2026.pdf",
    facts: "Sidewalk Repair is a separate permit for repair, replacement, widening, material changes or new sidewalks/curb. Curb Cut related required repairs have an exception. It is NOT one of this demo's three choices; do not force it into Opening. Street tree in work area requires City Forester review. Existing-condition photos and a work zone diagram (or replacement ROW/site plan) are required; site plan optional at application, may be required for issuance. Insurance certificate required with annual-insurance exception.",
  },
};

export const currentDomiContext = `
CURRENT SOURCE REGISTER, retrieved ${domiSources.checkedOn}. Cite source title/date and URL when giving a rule.
${Object.entries(domiSources).filter(([key]) => key !== "checkedOn").map(([title, source]) => {
  const s = source as { date: string; url: string; facts: string };
  return `${title}: ${s.date}; ${s.url}\n${s.facts}`;
}).join("\n")}
These excerpts are not exhaustive. Unknown or conflicting rules, exact fees, project eligibility and exceptions must be explicitly flagged as unconfirmed and referred to DOMI. Do not infer a document's publication year from its URL.
Do not use older process guidance to override these sources. Demo-required fields are NOT the full City's requirements. Homeowner status does not exempt someone who hires a contractor from providing contractor details in the official application.
`;
