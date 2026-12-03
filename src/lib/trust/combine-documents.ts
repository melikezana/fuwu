"use client";

import { resizeImageForUpload } from "@/lib/utils/resizeImageForUpload";

/**
 * Bir belge türü için seçilen birden fazla fotoğraf/PDF'i (ör. kimliğin ön ve arka yüzü,
 * birden çok sertifika sayfası) tarayıcıda tek bir PDF'te birleştirir. Dosyalar sunucuya
 * ayrı ayrı gitmez; yükleme sınırı (5 MB) birleşik dosya için geçerlidir.
 */

export const DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_MAX_FILES = 10;
const ACCEPTED = ["application/pdf", "image/jpeg", "image/png"];

export class DocumentPrepareError extends Error {}

export function documentFileProblem(file: File) {
  if (!ACCEPTED.includes(file.type)) return `${file.name}: yalnızca PDF, JPG veya PNG eklenebilir.`;
  if (file.size === 0) return `${file.name}: dosya boş görünüyor.`;
  if (file.size > 25 * 1024 * 1024) return `${file.name}: dosya çok büyük (en fazla 25 MB seçilebilir, gönderirken küçültülür).`;
  return null;
}

async function shrinkImage(file: File, maxDimension: number, quality: number) {
  const smaller = await resizeImageForUpload(file, maxDimension, quality, true);
  return smaller.size < file.size ? smaller : file;
}

async function combine(files: File[], maxDimension: number, quality: number) {
  const { PDFDocument } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  for (const file of files) {
    if (file.type === "application/pdf") {
      let source;
      try {
        source = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: false });
      } catch {
        throw new DocumentPrepareError(`${file.name}: PDF açılamadı (şifreli ya da bozuk olabilir). Şifresiz bir kopya seç.`);
      }
      const pages = await pdf.copyPages(source, source.getPageIndices());
      pages.forEach(page => pdf.addPage(page));
      continue;
    }
    const image = await shrinkImage(file, maxDimension, quality);
    const bytes = await image.arrayBuffer();
    const embedded = image.type === "image/png" ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
    // A4 sayfaya oranı korunarak yerleştirilir.
    const pageWidth = 595.28, pageHeight = 841.89, margin = 24;
    const scale = Math.min((pageWidth - margin * 2) / embedded.width, (pageHeight - margin * 2) / embedded.height, 1);
    const width = embedded.width * scale, height = embedded.height * scale;
    const page = pdf.addPage([pageWidth, pageHeight]);
    page.drawImage(embedded, { x: (pageWidth - width) / 2, y: (pageHeight - height) / 2, width, height });
  }
  pdf.setTitle("FUWU usta belgesi");
  pdf.setProducer("FUWU");
  const bytes = await pdf.save();
  return new File([bytes as BlobPart], "belge.pdf", { type: "application/pdf" });
}

/** Gönderilecek tek dosyayı hazırlar: tek dosya ise gerekirse küçültür, birden fazlaysa birleştirir. */
export async function prepareDocumentUpload(files: File[]): Promise<File> {
  if (files.length === 0) throw new DocumentPrepareError("Önce en az bir dosya seç.");
  if (files.length > DOCUMENT_MAX_FILES) throw new DocumentPrepareError(`Bir belgeye en fazla ${DOCUMENT_MAX_FILES} sayfa eklenebilir.`);
  for (const file of files) {
    const problem = documentFileProblem(file);
    if (problem) throw new DocumentPrepareError(problem);
  }
  if (files.length === 1) {
    const [file] = files;
    if (file.type !== "application/pdf" && file.size > 4 * 1024 * 1024) {
      const smaller = await shrinkImage(file, 2400, 0.9);
      if (smaller.size <= DOCUMENT_MAX_BYTES) return smaller;
    }
    if (file.size <= DOCUMENT_MAX_BYTES) return file;
    if (file.type === "application/pdf") throw new DocumentPrepareError(`${file.name}: PDF 5 MB'tan büyük. Daha küçük bir kopya seç ya da sayfaların fotoğrafını çek.`);
  }
  // Önce iyi kalitede dene; sınırı aşarsa daha küçük boyutla tekrar dene.
  for (const [maxDimension, quality] of [[2000, 0.82], [1600, 0.72], [1280, 0.62]] as const) {
    const combined = await combine(files, maxDimension, quality);
    if (combined.size <= DOCUMENT_MAX_BYTES) return combined;
  }
  throw new DocumentPrepareError("Seçtiğin dosyalar birlikte 5 MB'ı aşıyor. Sayfa sayısını azalt ya da PDF'leri küçült.");
}
