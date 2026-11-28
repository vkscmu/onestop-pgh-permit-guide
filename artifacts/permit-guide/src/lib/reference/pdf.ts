import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { displayValue, referenceHeading } from "./common";
import type { ReferencePacket } from "./types";

const W = 612, H = 792, M = 46, CONTENT = W - M * 2, BOTTOM = 47;
const NAVY = rgb(0.08, 0.16, 0.28), INK = rgb(0.12, 0.16, 0.21), MUTED = rgb(0.34, 0.38, 0.43);

/** Actual text-based PDF, not a screenshot or a browser print-dialog wrapper. */
export async function renderReferencePdf(packet: ReferencePacket, fontBytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fontBytes, { subset: true });
  doc.setTitle(`OneStopPGH ${referenceHeading(packet)} - practice reference`);
  doc.setSubject("Field labels and entered answers for manual reference. Not submitted; City import compatibility unverified.");
  doc.setAuthor("OneStopPGH Permit Practice");
  const supported = new Set(font.getCharacterSet());
  let usedEscapes = false;
  const safe = (text: string) => Array.from(text.replace(/\r\n?/g, "\n").replace(/\t/g, "    "))
    .filter(c => c === "\n" || (c.codePointAt(0)! >= 32 && c.codePointAt(0) !== 127))
    .map(c => {
      if (c === "\n" || supported.has(c.codePointAt(0)!)) return c;
      usedEscapes = true;
      return `[U+${c.codePointAt(0)!.toString(16).toUpperCase()}]`;
    }).join("");

  let page: PDFPage;
  let y = 0;
  const newPage = () => {
    page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: H - 29, width: W, height: 29, color: NAVY });
    page.drawText("ONESTOPPGH | PRACTICE REFERENCE - NOT SUBMITTED", { x: M, y: H - 19, size: 8, font, color: rgb(1, 1, 1) });
    y = H - 57;
    for (const text of wrapPdfText(safe(referenceHeading(packet)), font, 16, CONTENT)) {
      page.drawText(text, { x: M, y, size: 16, font, color: NAVY });
      y -= 23;
    }
  };
  const need = (height: number) => { if (y - height < BOTTOM) newPage(); };
  const line = (text: string, size: number, color = INK, indent = 0) => {
    need(size * 1.45);
    page.drawText(text, { x: M + indent, y, size, font, color });
    y -= size * 1.45;
  };
  const paragraph = (text: string, size = 10, color = INK, indent = 0) => {
    for (const wrapped of wrapPdfText(safe(text), font, size, CONTENT - indent)) line(wrapped, size, color, indent);
    y -= 4;
  };
  const heading = (title: string) => {
    need(56); y -= 9;
    page.drawLine({ start: { x: M, y: y + 5 }, end: { x: W - M, y: y + 5 }, thickness: 0.7, color: rgb(0.83, 0.85, 0.88) });
    paragraph(title, 12, NAVY);
  };
  newPage();
  paragraph(`Generated: ${packet.generatedAt}`, 8, MUTED);
  paragraph(packet.review.incomplete ? "INCOMPLETE PRACTICE DRAFT — review the notes below." : "Practice fields prepared — still not verified, approved or submitted.", 10, NAVY);
  paragraph("Use the labels and answers below while completing the official portal. Blank answers are marked Not provided. Recorded portal defaults and practice declarations are identified separately.", 9, MUTED);
  for (const warning of packet.warnings) paragraph(warning, 8.5, MUTED);
  paragraph(`Official portal: ${packet.officialPortal}`, 8.5, MUTED);
  if (packet.review.issues.length) {
    heading("Items to review before using the official portal");
    packet.review.issues.forEach((issue, i) => paragraph(`${i + 1}. ${issue}`, 9));
  }
  for (const section of packet.sections) {
    heading(section.title);
    for (const field of section.fields) {
      need(42);
      paragraph(field.label, 9, NAVY);
      paragraph(displayValue(field.value), 10.5, INK, 9);
      if (field.source !== "resident") paragraph(`Source: ${field.source === "portal-default" ? "recorded portal default (not a user-entered project fact)" : field.source}.`, 8, MUTED, 9);
      if (field.note) paragraph(field.note, 8.5, MUTED, 9);
      y -= 4;
    }
  }
  heading("Supporting file inventory — metadata only");
  paragraph(`Attachment list status: ${packet.documentsStatus}. File contents are not embedded. Attach supporting documents separately if required by the official portal. No files have been submitted or approved.`, 9, MUTED);
  if (!packet.attachments.length) paragraph("No supporting files included in this reference inventory.", 10);
  packet.attachments.forEach((a, i) => {
    need(46);
    paragraph(`${i + 1}. ${a.name}`, 10, NAVY);
    paragraph(`Document Type: ${a.documentType || "Not selected"}\nSize: ${a.sizeBytes} bytes\nComments: ${a.comments || "Not provided"}\nVerification: not verified or approved.`, 9, INK, 9);
  });
  if (usedEscapes) {
    heading("Character rendering note");
    paragraph("Some characters are not available in the bundled PDF font and are shown explicitly as [U+hex] code points, rather than being silently omitted. The JSON retains the exact original Unicode text.", 9, MUTED);
  }
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 33 }, end: { x: W - M, y: 33 }, thickness: 0.5, color: rgb(0.83, 0.85, 0.88) });
    p.drawText(`Practice only | Not submitted | Page ${i + 1} of ${pages.length}`, { x: M, y: 20, size: 8, font, color: MUTED });
  });
  return doc.save();
}

/** Wraps long paragraphs AND unbroken strings without dropping their content. */
export function wrapPdfText(text: string, font: Pick<PDFFont, "widthOfTextAtSize">, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    if (!paragraph) { lines.push(""); continue; }
    let line = "";
    // Preserve whitespace inside answers; line wrapping alone changes presentation.
    for (const token of paragraph.match(/\S+|\s+/gu) ?? []) {
      if (font.widthOfTextAtSize(line + token, size) <= width) { line += token; continue; }
      if (line.trim()) { lines.push(line.trimEnd()); line = ""; }
      if (!token.trim()) continue;
      if (font.widthOfTextAtSize(token, size) <= width) { line = token; continue; }
      for (const char of Array.from(token)) {
        if (line && font.widthOfTextAtSize(line + char, size) > width) { lines.push(line); line = ""; }
        line += char;
      }
    }
    if (line) lines.push(line.trimEnd());
  }
  return lines;
}
