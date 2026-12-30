import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedDocumentResult {
  extractedText: string;
  pageCount: number;
  previewImageUrl?: string;
  isScannedPdf: boolean;
  summaryBadge: string;
}

export async function parsePdfFile(file: File): Promise<ParsedDocumentResult> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const maxPages = Math.min(pdf.numPages, 5);
  const pageTexts: string[] = [];
  let previewImageUrl: string | undefined;

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    const page = await pdf.getPage(pageNum);

    // Render Page 1 as a visual preview thumbnail (also serves as VLM fallback for scanned PDFs)
    if (pageNum === 1) {
      try {
        const viewport = page.getViewport({ scale: 1.35 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
          previewImageUrl = canvas.toDataURL('image/jpeg', 0.84);
        }
      } catch {
        // Ignore preview rendering errors if headless canvas fails
      }
    }

    // Group PDF text items by vertical Y coordinate to preserve natural resume line breaks
    const textContent = await page.getTextContent();
    const rows: Array<{ y: number; items: Array<{ x: number; str: string }> }> = [];

    for (const rawItem of textContent.items as any[]) {
      const str = typeof rawItem.str === 'string' ? rawItem.str : '';
      if (!str.trim()) continue;
      const x = rawItem.transform ? Number(rawItem.transform[4] || 0) : 0;
      const y = rawItem.transform ? Number(rawItem.transform[5] || 0) : 0;

      const existingRow = rows.find((r) => Math.abs(r.y - y) < 4.5);
      if (existingRow) {
        existingRow.items.push({ x, str });
      } else {
        rows.push({ y, items: [{ x, str }] });
      }
    }

    // Sort top-to-bottom (higher Y first in PDF coordinates), then left-to-right
    rows.sort((a, b) => b.y - a.y);
    const lines = rows.map((row) => {
      row.items.sort((a, b) => a.x - b.x);
      return row.items.map((it) => it.str).join(' ');
    });

    pageTexts.push(lines.join('\n'));
  }

  const fullText = pageTexts.join('\n\n').trim();
  const nonSpaceLength = fullText.replace(/\s+/g, '').length;
  const isScannedPdf = nonSpaceLength < 35;

  return {
    extractedText: fullText,
    pageCount: pdf.numPages,
    previewImageUrl,
    isScannedPdf,
    summaryBadge: isScannedPdf
      ? `共 ${pdf.numPages} 页 · 扫描件图像模式 (移交 VLM 视觉识图)`
      : `共 ${pdf.numPages} 页 · 成功提取 ${nonSpaceLength} 字文本流`,
  };
}

export async function parseDocxFile(file: File): Promise<ParsedDocumentResult> {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  const text = (result.value || '').trim();
  const charCount = text.replace(/\s+/g, '').length;
  return {
    extractedText: text,
    pageCount: 1,
    isScannedPdf: false,
    summaryBadge: `Word 简历 · 成功提取 ${charCount} 字文本流`,
  };
}
