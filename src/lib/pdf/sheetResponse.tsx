import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { DetailSheetDocument } from "./DetailSheetDocument";
import type { SheetData } from "./detailSheets";

/** Text sizes to try, largest first, until the sheet fits on one page. */
const SCALES = [1, 0.92, 0.85, 0.78, 0.72, 0.66];

const pageCount = (pdf: Buffer) => (pdf.toString("latin1").match(/\/Type\s*\/Page(?!s)/g) ?? []).length;

/** The sheet as PDF bytes, shrunk as far as needed to fit one page (a very long one still runs onto more). */
export async function renderSheet(sheet: SheetData, printedOn: string, printedBy: string): Promise<Buffer> {
  let buffer: Buffer | undefined;
  for (const scale of SCALES) {
    buffer = await renderToBuffer(<DetailSheetDocument sheet={sheet} printedOn={printedOn} printedBy={printedBy} scale={scale} />);
    if (pageCount(buffer) <= 1) break;
  }
  return buffer!;
}

/** Renders an office-record sheet as a downloadable PDF. */
export async function sheetPdfResponse(sheet: SheetData, printedBy: string): Promise<NextResponse> {
  const printedOn = new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Karachi" });
  const buffer = await renderSheet(sheet, printedOn, printedBy);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${sheet.fileName}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
