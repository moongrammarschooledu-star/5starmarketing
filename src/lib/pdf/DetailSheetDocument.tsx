/* eslint-disable jsx-a11y/alt-text -- this is react-pdf's own <Image>, which has no alt attribute */
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { LOGO_ASPECT, LOGO_DATA_URI } from "./logoData";
import type { SheetData, SheetPoint } from "./detailSheets";

// A clean, black-on-white A4 sheet meant to be printed and filed as an office
// record: company header, record line, short bullet points under plain
// headings, a space for signatures, and page numbers. Only a thin red line of
// colour, so it prints well on any printer.
//
// The sheet should fit on ONE page: short points sit two to a row, and
// sheetResponse.tsx renders again with a smaller `scale` if it still runs over.

const RED = "#C81E2C";
const INK = "#1A1A1A";
const MUTED = "#555555";
const LINE = "#BBBBBB";

/** A point this short fits in half the page width. */
const HALF_WIDTH_CHARS = 44;

function makeStyles(s: number) {
  return StyleSheet.create({
    page: { fontFamily: "Helvetica", fontSize: 10.5 * s, color: INK, paddingTop: 80, paddingBottom: 44, paddingHorizontal: 36, lineHeight: 1.3 },
    header: { position: "absolute", top: 20, left: 36, right: 36, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 2, borderBottomColor: RED, paddingBottom: 6 },
    logo: { width: 72, height: 72 / LOGO_ASPECT },
    company: { textAlign: "right" },
    companyName: { fontFamily: "Helvetica-Bold", fontSize: 12, lineHeight: 1.3 },
    companyLine: { fontSize: 8.5, lineHeight: 1.3, color: MUTED },
    footer: { position: "absolute", bottom: 18, left: 36, right: 36, flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: LINE, paddingTop: 5 },
    footerText: { fontSize: 8, lineHeight: 1.3, color: MUTED },
    kind: { fontFamily: "Helvetica-Bold", fontSize: 9 * s, color: RED, letterSpacing: 1 },
    title: { fontFamily: "Helvetica-Bold", fontSize: 15 * s, marginTop: 3 * s },
    recordRow: { flexDirection: "row", flexWrap: "wrap", marginTop: 5 * s, borderWidth: 1, borderColor: LINE, padding: 5 * s },
    recordCell: { marginRight: 22, fontSize: 9 * s },
    h2: { fontFamily: "Helvetica-Bold", fontSize: 10.5 * s, marginTop: 8 * s, marginBottom: 3 * s, paddingBottom: 2 * s, borderBottomWidth: 1, borderBottomColor: INK, textTransform: "uppercase", letterSpacing: 0.6 },
    row: { flexDirection: "row" },
    point: { flexDirection: "row", marginBottom: 1.5 * s, width: "100%" },
    half: { width: "50%", paddingRight: 8 },
    bullet: { width: 11 * s, fontFamily: "Helvetica-Bold" },
    pointText: { flex: 1 },
    bold: { fontFamily: "Helvetica-Bold" },
    sign: { flexDirection: "row", justifyContent: "space-between", marginTop: 26 * s },
    signBox: { width: "30%", borderTopWidth: 1, borderTopColor: INK, paddingTop: 3, fontSize: 8.5 * s, color: MUTED },
  });
}

type Styles = ReturnType<typeof makeStyles>;

const isShort = (p: SheetPoint) => (typeof p === "string" ? p.length : p.label.length + p.value.length + 2) <= HALF_WIDTH_CHARS;

/** Groups neighbouring short points into pairs; a long point keeps a full row to itself. */
function toRows(points: SheetPoint[]): SheetPoint[][] {
  const rows: SheetPoint[][] = [];
  for (const p of points) {
    const last = rows[rows.length - 1];
    if (isShort(p) && last && last.length === 1 && isShort(last[0])) last.push(p);
    else rows.push([p]);
  }
  return rows;
}

function Point({ p, styles }: { p: SheetPoint; styles: Styles }) {
  return (
    <View style={isShort(p) ? [styles.point, styles.half] : styles.point}>
      <Text style={styles.bullet}>{"•"}</Text>
      {typeof p === "string" ? (
        <Text style={styles.pointText}>{p}</Text>
      ) : (
        <Text style={styles.pointText}>
          <Text style={styles.bold}>{p.label}: </Text>
          {p.value}
        </Text>
      )}
    </View>
  );
}

export function DetailSheetDocument({
  sheet,
  printedOn,
  printedBy,
  scale = 1,
}: {
  sheet: SheetData;
  printedOn: string;
  printedBy: string;
  scale?: number;
}) {
  const styles = makeStyles(scale);
  return (
    <Document title={`${sheet.title} - office record`} author="5STAR.M Estate & Builders">
      <Page size="A4" style={styles.page}>
        <View style={styles.header} fixed>
          <Image src={LOGO_DATA_URI} style={styles.logo} />
          <View style={styles.company}>
            <Text style={styles.companyName}>5STAR.M Estate &amp; Builders</Text>
            <Text style={styles.companyLine}>1037-E-1 Johar Town, Lahore, Pakistan</Text>
            <Text style={styles.companyLine}>0308-6010310  |  5starmestate.com</Text>
          </View>
        </View>

        <Text style={styles.kind}>{sheet.kind}</Text>
        <Text style={styles.title}>{sheet.title}</Text>
        <View style={styles.recordRow}>
          {sheet.recordNo ? (
            <Text style={styles.recordCell}>
              <Text style={styles.bold}>Record no.: </Text>
              {sheet.recordNo}
            </Text>
          ) : null}
          <Text style={styles.recordCell}>
            <Text style={styles.bold}>Printed on: </Text>
            {printedOn}
          </Text>
          <Text style={styles.recordCell}>
            <Text style={styles.bold}>Printed by: </Text>
            {printedBy}
          </Text>
        </View>

        {sheet.sections.map((s) => (
          <View key={s.heading}>
            <Text style={styles.h2} minPresenceAhead={40}>
              {s.heading}
            </Text>
            {toRows(s.points).map((row, i) => (
              <View key={i} style={styles.row} wrap={false}>
                {row.map((p, j) => (
                  <Point key={j} p={p} styles={styles} />
                ))}
              </View>
            ))}
          </View>
        ))}

        <View style={styles.sign} wrap={false}>
          <Text style={styles.signBox}>Prepared by</Text>
          <Text style={styles.signBox}>Checked by</Text>
          <Text style={styles.signBox}>Date</Text>
        </View>

        <View style={styles.footer} fixed>
          <Text style={styles.footerText}>Confidential - for office record only. Do not share outside the company.</Text>
          <Text style={styles.footerText} render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
