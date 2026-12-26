/**
 * Excel (.xlsx) export: one row per note, its cover embedded in the row.
 *
 * An .xlsx is a ZIP of XML files. The few parts needed are written by hand
 * because the usual libraries would add several hundred KB to the extension.
 */

import { type PostData } from "./csv";
import { lastingImageUrl } from "./video";

export interface CoverImage {
  bytes: Uint8Array<ArrayBuffer>; // always a JPEG, which every spreadsheet app can show
  width: number;
  height: number;
}

type CellKind = "text" | "number" | "link";

interface Column {
  title: string;
  width: number;
  kind: CellKind;
  value: (row: PostData) => string;
}

// Titles are English in every UI language and named as in the CSV, so files
// from different users can be read the same way.
const COLUMNS: Column[] = [
  { title: "Note ID", width: 27, kind: "text", value: (row) => row.noteId },
  { title: "Cover", width: 13.7109375, kind: "text", value: () => "" }, // 96 px wide
  { title: "Title", width: 32, kind: "text", value: (row) => row.title },
  { title: "Author Name", width: 18, kind: "text", value: (row) => row.authorName },
  { title: "Publish Time", width: 18, kind: "text", value: (row) => row.publishTime },
  { title: "Like Count", width: 14, kind: "number", value: (row) => row.likeCount },
  { title: "Collect Count", width: 14, kind: "number", value: (row) => row.collectCount },
  { title: "Comment Count", width: 15, kind: "number", value: (row) => row.commentCount },
  { title: "Shared Count", width: 14, kind: "number", value: (row) => row.sharedCount },
  { title: "Note URL", width: 28, kind: "link", value: (row) => row.noteUrl },
  { title: "Author URL", width: 28, kind: "link", value: (row) => row.authorUrl },
];
const COVER_COLUMN = COLUMNS.findIndex(({ title }) => title === "Cover");

// Cover cell and the box the picture is fitted into, in pixels.
const CELL_WIDTH = 96;
const CELL_HEIGHT = 128;
const CELL_PADDING = 4;
const EMU_PER_PIXEL = 9525;
const POINTS_PER_PIXEL = 0.75;

// Excel reports a file as damaged when it goes over either of these.
const MAX_CELL_LENGTH = 32767;
const MAX_LINKS = 65530;

// Indexes into cellXfs in STYLES.
const STYLE_HEADER = 1;
const STYLE_TEXT = 2;
const STYLE_LINK = 3;

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const NS_PACKAGE_REL = "http://schemas.openxmlformats.org/package/2006/relationships";
const NS_DRAWING = "http://schemas.openxmlformats.org/drawingml/2006/main";
const NS_SHEET_DRAWING = "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing";

const STYLES = `${XML_HEAD}<styleSheet xmlns="${NS_MAIN}">
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top"/></xf></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

function escapeXml(text: string): string {
  return (
    text
      // Control characters and halves of a split emoji are illegal in XML, and
      // a single one makes Excel call the whole file corrupt.
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
      .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
  );
}

/** Cell reference such as "C5" or, past column Z, "AB5". */
function cellRef(columnIndex: number, rowNumber: number): string {
  let letters = "";
  for (let rest = columnIndex; rest >= 0; rest = Math.floor(rest / 26) - 1) {
    letters = String.fromCharCode(65 + (rest % 26)) + letters;
  }
  return letters + rowNumber;
}

// Inline strings are never read as formulas, so titles starting with "=" need
// no guarding here, unlike in the CSV.
function textCell(ref: string, text: string, style: number): string {
  if (!text) return `<c r="${ref}" s="${style}"/>`;
  const safe = escapeXml(text.slice(0, MAX_CELL_LENGTH));
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${safe}</t></is></c>`;
}

function relationships(entries: string[]): string {
  return `${XML_HEAD}<Relationships xmlns="${NS_PACKAGE_REL}">${entries.join("")}</Relationships>`;
}

/** Places cover `index` centred in the cover cell of sheet row `rowNumber`. */
function pictureAnchor(cover: CoverImage, index: number, rowNumber: number): string {
  const scale = Math.min(
    (CELL_WIDTH - 2 * CELL_PADDING) / cover.width,
    (CELL_HEIGHT - 2 * CELL_PADDING) / cover.height,
  );
  const width = Math.round(cover.width * scale);
  const height = Math.round(cover.height * scale);
  const left = Math.round((CELL_WIDTH - width) / 2);
  const top = Math.round((CELL_HEIGHT - height) / 2);
  const corner = (x: number, y: number) =>
    `<xdr:col>${COVER_COLUMN}</xdr:col><xdr:colOff>${x * EMU_PER_PIXEL}</xdr:colOff>` +
    `<xdr:row>${rowNumber - 1}</xdr:row><xdr:rowOff>${y * EMU_PER_PIXEL}</xdr:rowOff>`;
  // "twoCell" ties the picture to its cell, so it follows the row when the
  // sheet is sorted and hides with it when filtered.
  return (
    `<xdr:twoCellAnchor editAs="twoCell"><xdr:from>${corner(left, top)}</xdr:from>` +
    `<xdr:to>${corner(left + width, top + height)}</xdr:to>` +
    `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${index + 1}" name="Cover ${index}"/>` +
    `<xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>` +
    `<xdr:blipFill><a:blip r:embed="rId${index}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
    `<xdr:spPr><a:xfrm><a:off x="0" y="0"/>` +
    `<a:ext cx="${width * EMU_PER_PIXEL}" cy="${height * EMU_PER_PIXEL}"/></a:xfrm>` +
    `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:twoCellAnchor>`
  );
}

/**
 * Builds the workbook. `covers` runs parallel to `rows`; null leaves that
 * row's cover cell empty.
 */
export function buildXlsx(
  rows: PostData[],
  covers: (CoverImage | null)[],
): Blob {
  // One column per image, because a cell can hold only one link.
  const imageColumnCount = rows.reduce((most, row) => Math.max(most, row.imageUrls.length), 0);
  const columns: Column[] = [
    ...COLUMNS,
    ...Array.from({ length: imageColumnCount }, (_, i): Column => ({
      title: `Image URL ${i + 1}`,
      width: 20,
      kind: "link",
      value: (row) => (row.imageUrls[i] ? lastingImageUrl(row.imageUrls[i]) : ""),
    })),
  ];
  const sheetRows = [
    `<row r="1">${columns.map(({ title }, i) => textCell(cellRef(i, 1), title, STYLE_HEADER)).join("")}</row>`,
  ];
  const links: string[] = [];
  const sheetRels: string[] = [];
  const anchors: string[] = [];
  const drawingRels: string[] = [];
  const media: ZipEntry[] = [];

  rows.forEach((row, rowIndex) => {
    const rowNumber = rowIndex + 2; // row 1 is the header
    const cells = columns.map(({ kind, value }, columnIndex) => {
      const ref = cellRef(columnIndex, rowNumber);
      const text = value(row);
      if (kind === "number" && /^\d+$/.test(text)) {
        return `<c r="${ref}" s="${STYLE_TEXT}"><v>${text}</v></c>`;
      }
      if (kind === "link" && text && links.length < MAX_LINKS) {
        const id = `rId${sheetRels.length + 1}`;
        sheetRels.push(
          `<Relationship Id="${id}" Type="${NS_REL}/hyperlink" Target="${escapeXml(text)}" TargetMode="External"/>`,
        );
        links.push(`<hyperlink ref="${ref}" r:id="${id}"/>`);
        return textCell(ref, text, STYLE_LINK);
      }
      return textCell(ref, text, STYLE_TEXT);
    });
    sheetRows.push(
      `<row r="${rowNumber}" ht="${CELL_HEIGHT * POINTS_PER_PIXEL}" customHeight="1">${cells.join("")}</row>`,
    );

    const cover = covers[rowIndex];
    if (cover) {
      const index = media.length + 1;
      media.push({ name: `xl/media/image${index}.jpeg`, bytes: cover.bytes });
      drawingRels.push(
        `<Relationship Id="rId${index}" Type="${NS_REL}/image" Target="../media/image${index}.jpeg"/>`,
      );
      anchors.push(pictureAnchor(cover, index, rowNumber));
    }
  });

  const hasPictures = media.length > 0;
  if (hasPictures) {
    sheetRels.push(
      `<Relationship Id="rIdDrawing" Type="${NS_REL}/drawing" Target="../drawings/drawing1.xml"/>`,
    );
  }

  // The order of these elements is fixed by the format.
  const sheet =
    `${XML_HEAD}<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_REL}">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${columns.map(({ width }, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join("")}</cols>` +
    `<sheetData>${sheetRows.join("")}</sheetData>` +
    (links.length ? `<hyperlinks>${links.join("")}</hyperlinks>` : "") +
    (hasPictures ? `<drawing r:id="rIdDrawing"/>` : "") +
    `</worksheet>`;

  const contentTypes =
    `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Default Extension="jpeg" ContentType="image/jpeg"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    (hasPictures
      ? `<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`
      : "") +
    `</Types>`;

  const encoder = new TextEncoder();
  const xml = (name: string, content: string): ZipEntry => ({ name, bytes: encoder.encode(content) });
  const entries = [
    xml("[Content_Types].xml", contentTypes),
    xml(
      "_rels/.rels",
      relationships([`<Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="xl/workbook.xml"/>`]),
    ),
    xml(
      "xl/workbook.xml",
      `${XML_HEAD}<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}"><sheets><sheet name="RedNote" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    xml(
      "xl/_rels/workbook.xml.rels",
      relationships([
        `<Relationship Id="rId1" Type="${NS_REL}/worksheet" Target="worksheets/sheet1.xml"/>`,
        `<Relationship Id="rId2" Type="${NS_REL}/styles" Target="styles.xml"/>`,
      ]),
    ),
    xml("xl/styles.xml", STYLES),
    xml("xl/worksheets/sheet1.xml", sheet),
  ];
  if (sheetRels.length) {
    entries.push(xml("xl/worksheets/_rels/sheet1.xml.rels", relationships(sheetRels)));
  }
  if (hasPictures) {
    entries.push(
      xml(
        "xl/drawings/drawing1.xml",
        `${XML_HEAD}<xdr:wsDr xmlns:xdr="${NS_SHEET_DRAWING}" xmlns:a="${NS_DRAWING}" xmlns:r="${NS_REL}">${anchors.join("")}</xdr:wsDr>`,
      ),
      xml("xl/drawings/_rels/drawing1.xml.rels", relationships(drawingRels)),
      ...media,
    );
  }
  return zip(entries, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

// --------------------------------------------------------------------- ZIP

interface ZipEntry {
  name: string; // ASCII only
  bytes: Uint8Array<ArrayBuffer>;
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  return crc;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const ZIP_VERSION = 20;
const ZIP_DATE_1980_01_01 = 0x21; // the earliest date the format can hold

/** Packs the entries uncompressed: nearly all of the size is JPEG already. */
function zip(entries: ZipEntry[], mimeType: string): Blob {
  const body: Uint8Array<ArrayBuffer>[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  let directorySize = 0;

  for (const { name, bytes } of entries) {
    const nameBytes = new TextEncoder().encode(name);
    // The local header and the directory entry share these 26 bytes.
    const shared = new DataView(new ArrayBuffer(26));
    shared.setUint16(0, ZIP_VERSION, true);
    shared.setUint16(8, ZIP_DATE_1980_01_01, true);
    shared.setUint32(10, crc32(bytes), true);
    shared.setUint32(14, bytes.length, true); // compressed size
    shared.setUint32(18, bytes.length, true);
    shared.setUint16(22, nameBytes.length, true);
    const sharedBytes = new Uint8Array(shared.buffer);

    const local = new Uint8Array(30 + nameBytes.length);
    local.set([0x50, 0x4b, 3, 4]);
    local.set(sharedBytes, 4);
    local.set(nameBytes, 30);
    body.push(local, bytes);

    const central = new Uint8Array(46 + nameBytes.length);
    central.set([0x50, 0x4b, 1, 2, ZIP_VERSION, 0]);
    central.set(sharedBytes, 6);
    new DataView(central.buffer).setUint32(42, offset, true);
    central.set(nameBytes, 46);
    directory.push(central);

    offset += local.length + bytes.length;
    directorySize += central.length;
  }

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...body, ...directory, end.buffer], { type: mimeType });
}
