import { crc32 } from "node:zlib";
import bwipjs from "bwip-js/node";
import { BusinessError } from "../lib/policy.ts";
import type { DeviceLabel } from "./labels.ts";

const xml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");
// Small, uncompressed OPC archive; no external ZIP/runtime dependency is needed.
function archive(files: [string, Buffer][]) {
  const local: Buffer[] = [],
    central: Buffer[] = [];
  let offset = 0;
  for (const [path, data] of files) {
    const name = Buffer.from(path),
      crc = crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50);
    head.writeUInt16LE(20, 4);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(name.length, 26);
    const index = Buffer.alloc(46);
    index.writeUInt32LE(0x02014b50);
    index.writeUInt16LE(20, 4);
    index.writeUInt16LE(20, 6);
    index.writeUInt32LE(crc, 16);
    index.writeUInt32LE(data.length, 20);
    index.writeUInt32LE(data.length, 24);
    index.writeUInt16LE(name.length, 28);
    index.writeUInt32LE(offset, 42);
    local.push(head, name, data);
    central.push(index, name);
    offset += head.length + name.length + data.length;
  }
  const directory = Buffer.concat(central),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}
const para = (
  text: string,
  size = 12,
  center = false,
  pageBreak = false,
  after = 0,
  before = 0,
) =>
  `<w:p><w:pPr>${pageBreak ? "<w:pageBreakBefore/>" : ""}<w:spacing w:before="${before}" w:after="${after}" w:line="${size * 10 + 20}" w:lineRule="exact"/><w:jc w:val="${center ? "center" : "left"}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:b/><w:color w:val="000000"/><w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
export async function labelsDocx(labels: DeviceLabel[]) {
  if (!labels.length || labels.length > 500)
    throw new BusinessError("Choose between 1 and 500 stickers per download");
  const files: [string, Buffer][] = [];
  const relationships: string[] = [],
    body: string[] = [];
  for (const [i, label] of labels.entries()) {
    if (!/^[A-Z0-9-]{4,40}$/.test(label.barcode))
      throw new BusinessError("Invalid stock ID");
    const qrOptions = {
      bcid: "qrcode",
      text: label.barcode,
      eclevel: "M",
      scale: 12,
      padding: 4,
      backgroundcolor: "FFFFFF",
    };
    files.push([`word/media/qr${i}.png`, await bwipjs.toBuffer(qrOptions)]);
    relationships.push(
      `<Relationship Id="qr${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/qr${i}.png"/>`,
    );
    const extent = label.compact ? 432000 : 576000;
    const image = `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${extent}" cy="${extent}"/><wp:docPr id="${i + 1}" name="Device QR"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="QR"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="qr${i}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${extent}" cy="${extent}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    const section = `<w:sectPr><w:type w:val="nextPage"/><w:pgSz w:w="${label.compact ? 1701 : 2268}" w:h="${label.compact ? 1134 : 2608}"/><w:pgMar w:top="${label.compact ? 85 : 170}" w:right="${label.compact ? 113 : 170}" w:bottom="${label.compact ? 57 : 170}" w:left="${label.compact ? 113 : 170}" w:header="0" w:footer="0"/></w:sectPr>`;
    const finishSection = () =>
      body.push(
        i < labels.length - 1
          ? `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="1" w:lineRule="exact"/>${section}</w:pPr></w:p>`
          : section,
      );
    if (!label.compact)
      body.push(para("DENCES COMPUTERS & MOBILE", 10, false, false, 120));
    body.push(
      para(
        label.name,
        label.compact ? 12 : 15,
        true,
        false,
        label.compact ? 0 : 240,
      ),
    );
    if (label.compact) {
      body.push(image);
      finishSection();
      continue;
    }
    const details = [
      `Storage: ${label.storage || "—"}`,
      `OS: ${label.osVersion || "Unknown"}`,
      `Condition: ${label.condition}`,
      `Colour: ${label.color || "—"}`,
      `Battery: ${label.batteryHealth == null ? "Unknown" : label.batteryHealth + "%"}`,
    ]
      .map((s) => para(s, 12))
      .join("");
    const cell = (content: string, width: number) =>
      `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/><w:tcMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tcMar></w:tcPr>${content}</w:tc>`;
    body.push(
      `<w:tbl><w:tblPr><w:tblW w:w="1928" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="992"/><w:gridCol w:w="936"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(details, 992)}${cell(image, 936)}</w:tr></w:tbl>`,
      para(`IMEI: ${label.imei || "—"}`, 13, false, false, 0, 120),
    );
    if (label.imei2) body.push(para(`IMEI 2: ${label.imei2}`, 13));
    finishSection();
  }
  const ns =
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const add = (path: string, text: string) =>
    files.push([path, Buffer.from(text)]);
  add(
    "[Content_Types].xml",
    '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  add(
    "_rels/.rels",
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="document" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  add(
    "word/_rels/document.xml.rels",
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationships.join("")}</Relationships>`,
  );
  add(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8"?><w:document ${ns}><w:body>${body.join("")}</w:body></w:document>`,
  );
  return archive(files);
}
