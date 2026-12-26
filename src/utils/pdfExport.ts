import html2canvas from 'html2canvas';
import {jsPDF} from 'jspdf';

/**
 * Tailwind v4 compiles colors with oklch() / oklab() / color-mix() inside global stylesheets.
 * html2canvas v1.4.1 throws when parsing those CSS color functions even when the captured node
 * only uses inline hex colors. Removing incompatible stylesheets inside the cloned document
 * keeps rendering 100% crisp and crash-free across mobile & desktop browsers.
 */
export function sanitizeClonedDocumentForHtml2Canvas(clonedDoc: Document): void {
  const styles = Array.from(clonedDoc.querySelectorAll('style'));
  for (const styleEl of styles) {
    const cssText = styleEl.textContent || '';
    if (
      cssText.includes('oklch') ||
      cssText.includes('oklab') ||
      cssText.includes('color-mix')
    ) {
      styleEl.remove();
    }
  }

  const links = Array.from(clonedDoc.querySelectorAll('link[rel="stylesheet"]'));
  for (const linkEl of links) {
    const href = linkEl.getAttribute('href') || '';
    // Keep Google Fonts links so Urdu webfonts stay available; remove bundled Tailwind CSS sheets
    if (!href.includes('fonts.googleapis.com')) {
      linkEl.remove();
    }
  }

  const reset = clonedDoc.createElement('style');
  reset.textContent = `
    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      background: #FFFFFF !important;
      color: #111827 !important;
      direction: rtl;
      font-family: "IBM Plex Sans Arabic", "Noto Nastaliq Urdu", system-ui, sans-serif;
    }
    table {
      border-collapse: collapse;
    }
    img {
      display: block;
    }
  `;
  clonedDoc.head.appendChild(reset);
}

/**
 * Render an inline-styled hex DOM node to a crisp HTMLCanvasElement safely.
 */
export async function captureElementToCanvas(
  element: HTMLElement,
  options?: {scale?: number; windowWidth?: number; forceWidth?: number}
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Continue even if fonts API rejects
    }
  }

  return html2canvas(element, {
    scale: options?.scale ?? 2,
    useCORS: true,
    allowTaint: false,
    backgroundColor: '#FFFFFF',
    logging: false,
    windowWidth: options?.windowWidth ?? 820,
    onclone: (clonedDoc, clonedElement) => {
      sanitizeClonedDocumentForHtml2Canvas(clonedDoc);
      if (options?.forceWidth && clonedElement instanceof HTMLElement) {
        clonedElement.style.width = `${options.forceWidth}px`;
        clonedElement.style.maxWidth = `${options.forceWidth}px`;
      }
    },
  });
}

/**
 * Convert a captured canvas into a properly paginated portrait A4 jsPDF document + Blob.
 */
export function buildA4PdfFromCanvas(canvas: HTMLCanvasElement): {pdf: jsPDF; blob: Blob} {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 6;
  const printableWidth = pageWidth - margin * 2;
  const imgHeight = (canvas.height * printableWidth) / canvas.width;

  if (imgHeight <= pageHeight - margin * 2) {
    const imgData = canvas.toDataURL('image/jpeg', 0.94);
    pdf.addImage(imgData, 'JPEG', margin, margin, printableWidth, imgHeight);
  } else {
    const pageCanvasHeight = ((pageHeight - margin * 2) * canvas.width) / printableWidth;
    let positionY = 0;
    let pageIndex = 0;
    while (positionY < canvas.height) {
      const sliceHeight = Math.min(pageCanvasHeight, canvas.height - positionY);
      const sliceCanvas = document.createElement('canvas');
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = Math.max(1, Math.floor(sliceHeight));
      const ctx = sliceCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        ctx.drawImage(
          canvas,
          0,
          positionY,
          canvas.width,
          sliceHeight,
          0,
          0,
          canvas.width,
          sliceHeight
        );
      }
      const sliceData = sliceCanvas.toDataURL('image/jpeg', 0.93);
      if (pageIndex > 0) pdf.addPage();
      pdf.addImage(
        sliceData,
        'JPEG',
        margin,
        margin,
        printableWidth,
        (sliceHeight * printableWidth) / canvas.width
      );
      positionY += sliceHeight;
      pageIndex += 1;
    }
  }

  const blob = pdf.output('blob');
  return {pdf, blob};
}

/**
 * Download a Blob reliably on Android Chrome, iOS Safari, and desktop browsers.
 * Delays URL revocation so mobile download managers have enough time to read the Blob.
 */
export function downloadBlobReliably(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

/**
 * Sanitize a filename while preserving Urdu, Arabic, English letters, and numbers.
 * Strips only OS-illegal path characters so PDFs save cleanly under each customer's name.
 */
export function sanitizeUnicodeFileName(raw: string, fallback = 'abuhamad-statement'): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[\\/:*?"<>|\u0000-\u001F]+/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
  return cleaned || fallback;
}
