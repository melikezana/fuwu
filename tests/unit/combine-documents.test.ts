import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { DOCUMENT_MAX_FILES, DocumentPrepareError, prepareDocumentUpload } from "@/lib/trust/combine-documents";

// Belgelerim: bir belge türüne eklenen birden fazla sayfa tek PDF'te birleşir.
async function pdf(pages: number, name: string) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i += 1) doc.addPage([300, 400]);
  return new File([(await doc.save()) as BlobPart], name, { type: "application/pdf" });
}

describe("prepareDocumentUpload", () => {
  it("sends a single small PDF unchanged", async () => {
    const one = await pdf(1, "sertifika.pdf");
    expect(await prepareDocumentUpload([one])).toBe(one);
  });
  it("merges several PDFs into one file, keeping every page in order", async () => {
    const merged = await prepareDocumentUpload([await pdf(2, "myk.pdf"), await pdf(1, "ustalik.pdf")]);
    expect(merged.type).toBe("application/pdf");
    expect(merged.name).toBe("belge.pdf");
    const doc = await PDFDocument.load(await merged.arrayBuffer());
    expect(doc.getPageCount()).toBe(3);
    expect(new TextDecoder().decode(new Uint8Array(await merged.slice(0, 5).arrayBuffer()))).toBe("%PDF-");
  });
  it("rejects empty selections, unsupported types, too many pages and broken PDFs", async () => {
    await expect(prepareDocumentUpload([])).rejects.toBeInstanceOf(DocumentPrepareError);
    await expect(prepareDocumentUpload([new File(["x"], "not.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })])).rejects.toThrow(/PDF, JPG veya PNG/);
    const many = await Promise.all(Array.from({ length: DOCUMENT_MAX_FILES + 1 }, (_, i) => pdf(1, `${i}.pdf`)));
    await expect(prepareDocumentUpload(many)).rejects.toThrow(/en fazla/);
    await expect(prepareDocumentUpload([await pdf(1, "a.pdf"), new File(["not a pdf"], "bozuk.pdf", { type: "application/pdf" })])).rejects.toThrow(/bozuk\.pdf/);
  });
  it("refuses a single PDF over the 5 MB limit with a clear message", async () => {
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "buyuk.pdf", { type: "application/pdf" });
    await expect(prepareDocumentUpload([big])).rejects.toThrow(/5 MB/);
  });
});
