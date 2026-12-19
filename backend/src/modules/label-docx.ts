import { crc32 } from "node:zlib";
import bwipjs from "bwip-js/node";
import { BusinessError } from "../lib/policy.ts";
import type { DeviceLabel } from "./labels.ts";
import { labelGrade } from "../lib/label-grade.ts";
import { labelColor } from "../lib/label-color.ts";
import {
  phoneLabelBody,
  phoneLabelBlank,
  phoneLabelImei,
  phoneLabelStyles,
} from "../lib/phone-label-template.ts";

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
      // bwip-js renders two pixels per module at scale 1; eight points gives
      // the same four-module quiet zone as the vector PDF.
      padding: 8,
      backgroundcolor: "FFFFFF",
    };
    files.push([`word/media/qr${i}.png`, await bwipjs.toBuffer(qrOptions)]);
    relationships.push(
      `<Relationship Id="qr${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/qr${i}.png"/>`,
    );
    const extent = label.compact ? 396000 : 540000;
    const image = `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${extent}" cy="${extent}"/><wp:docPr id="${i + 1}" name="Device QR"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="QR"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="qr${i}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${extent}" cy="${extent}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    const section = `<w:sectPr><w:type w:val="nextPage"/><w:pgSz w:w="${label.compact ? 1701 : 2268}" w:h="${label.compact ? 1134 : 2551}"/><w:pgMar w:top="${label.compact ? 57 : 0}" w:right="${label.compact ? 113 : 115}" w:bottom="${label.compact ? 28 : 0}" w:left="${label.compact ? 113 : 115}" w:header="0" w:footer="0"/></w:sectPr>`;
    const finishSection = () =>
      body.push(
        i < labels.length - 1
          ? `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="1" w:lineRule="exact"/>${section}</w:pPr></w:p>`
          : section,
      );
    if (label.compact) {
      const compactImage = image
        .replace(
          /<wp:inline[^>]*>/,
          '<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>342000</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>223200</wp:posOffset></wp:positionV>',
        )
        .replace("<wp:docPr", "<wp:wrapNone/><wp:docPr")
        .replace("</wp:inline>", "</wp:anchor>");
      body.push(
        `<w:tbl><w:tblPr><w:tblW w:w="1475" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid><w:gridCol w:w="1475"/></w:tblGrid><w:tr><w:trPr><w:trHeight w:val="280" w:hRule="exact"/></w:trPr><w:tc><w:tcPr><w:tcW w:w="1475" w:type="dxa"/><w:tcMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tcMar></w:tcPr>${para(label.name, 12, true)}</w:tc></w:tr></w:tbl>`,
        compactImage.replace(
          '<w:spacing w:before="0" w:after="0"/>',
          '<w:spacing w:before="0" w:after="0" w:line="652" w:lineRule="exact"/>',
        ),
        para(`SYS : ${label.barcode}`, 10, true).replace(
          'w:line="120"',
          'w:line="110"',
        ),
      );
      finishSection();
      continue;
    }
    // Retain the owner's paragraphs, Calibri sizes and inherited line spacing.
    // Position the single inventory QR slightly higher to clear the IMEI rows.
    const inline = image.match(/<wp:inline[\s\S]*<\/wp:inline>/)![0];
    const anchored = inline
      .replace(
        /<wp:inline[^>]*>/,
        '<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>828000</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>460800</wp:posOffset></wp:positionV>',
      )
      .replace("<wp:docPr", "<wp:wrapNone/><wp:docPr")
      .replace("</wp:inline>", "</wp:anchor>");
    const imei = (text: string) =>
      phoneLabelImei.replace("{{TEXT}}", xml(text));
    const values: Record<string, string> = {
      NAME: xml(label.name),
      STORAGE: xml(label.storage || "—"),
      CONDITION: xml(labelGrade(label.condition)),
      COLOUR: xml(labelColor(label.color)),
      BATTERY: xml(
        label.batteryHealth == null ? "Unknown" : `${label.batteryHealth}%`,
      ),
      BARCODE: xml(label.barcode),
      QR: `<w:r><w:drawing>${anchored}</w:drawing></w:r>`,
      IMEIS:
        (label.imei2 ? "" : phoneLabelBlank) +
        imei(`IMEI : ${label.imei || "—"}`) +
        (label.imei2 ? imei(`IMEI 2 : ${label.imei2}`) : ""),
    };
    body.push(
      phoneLabelBody.replace(
        /\{\{([A-Z]+)\}\}/g,
        (_, key: string) => values[key],
      ),
    );
    finishSection();
  }
  const ns =
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const add = (path: string, text: string) =>
    files.push([path, Buffer.from(text)]);
  add(
    "[Content_Types].xml",
    '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  );
  add(
    "_rels/.rels",
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="document" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  );
  add(
    "word/_rels/document.xml.rels",
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationships.join("")}<Relationship Id="styles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
  );
  add(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8"?><w:document ${ns}><w:body>${body.join("")}</w:body></w:document>`,
  );
  add("word/styles.xml", phoneLabelStyles);
  return archive(files);
}
