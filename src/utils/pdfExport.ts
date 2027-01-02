import html2canvas from 'html2canvas';
import {jsPDF} from 'jspdf';

/**
 * Tailwind v4 compiles colors with oklch() / oklab() / color-mix() inside global stylesheets.
 * html2canvas v1.4.1 throws when parsing those CSS color functions even when the captured node
 * only uses inline hex colors. Removing incompatible stylesheets inside the cloned document
 * keeps rendering 100% crisp and crash-free across mobile & desktop browsers.
 */
export function sanitizeClonedDocumentForHtml2Canvas(
  clonedDoc: Document,
  dir: 'rtl' | 'ltr' = 'rtl',
  stripExternalAssets = false
): void {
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
    // When offline or retrying, strip all external font sheets so html2canvas never hangs or throws
    if (stripExternalAssets || !href.includes('fonts.googleapis.com')) {
      linkEl.remove();
    }
  }

  if (stripExternalAssets) {
    const imgs = Array.from(clonedDoc.querySelectorAll('img'));
    for (const img of imgs) {
      const src = img.getAttribute('src') || '';
      if (/^https?:\/\//i.test(src) && !src.startsWith(window.location.origin)) {
        img.remove();
      }
    }
  }

  const reset = clonedDoc.createElement('style');
  reset.textContent = `
    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      letter-spacing: 0 !important;
      word-spacing: normal !important;
      font-variant-ligatures: normal !important;
    }
    html, body {
      background: #FFFFFF !important;
      color: #111827 !important;
      direction: ${dir};
      font-family: "Noto Sans Arabic", "Noto Naskh Arabic", system-ui, sans-serif;
      -webkit-font-smoothing: antialiased;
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

export interface PdfLinkAnnotation {
  xRatio: number;
  yRatio: number;
  wRatio: number;
  hRatio: number;
  url: string;
}

async function waitForFontsWithTimeout(timeoutMs = 900): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.ready) return;
  try {
    await Promise.race([
      document.fonts.ready,
      new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
    ]);
  } catch {
    // Continue even if fonts API rejects offline
  }
}

/**
 * Render an inline-styled hex DOM node to a crisp HTMLCanvasElement safely,
 * also returning normalized bounding boxes for any clickable a[data-pdf-link] elements.
 */
export async function captureElementToCanvas(
  element: HTMLElement,
  options?: {scale?: number; windowWidth?: number; forceWidth?: number}
): Promise<HTMLCanvasElement> {
  const result = await captureElementToCanvasWithLinks(element, options);
  return result.canvas;
}

export async function captureElementToCanvasWithLinks(
  element: HTMLElement,
  options?: {scale?: number; windowWidth?: number; forceWidth?: number}
): Promise<{canvas: HTMLCanvasElement; links: PdfLinkAnnotation[]}> {
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  await waitForFontsWithTimeout(isOffline ? 250 : 900);

  const elemDir = element.getAttribute('dir') === 'ltr' ? 'ltr' : 'rtl';
  const collectedLinks: PdfLinkAnnotation[] = [];

  const runCapture = async (stripExternal: boolean, useCors: boolean) => {
    collectedLinks.length = 0;
    return html2canvas(element, {
      scale: options?.scale ?? 2,
      useCORS: useCors,
      allowTaint: false,
      backgroundColor: '#FFFFFF',
      logging: false,
      imageTimeout: stripExternal ? 1500 : 4000,
      windowWidth: options?.windowWidth ?? 820,
      onclone: (clonedDoc, clonedElement) => {
        sanitizeClonedDocumentForHtml2Canvas(clonedDoc, elemDir, stripExternal);
        if (options?.forceWidth && clonedElement instanceof HTMLElement) {
          clonedElement.style.boxSizing = 'border-box';
          clonedElement.style.width = `${options.forceWidth}px`;
          clonedElement.style.maxWidth = `${options.forceWidth}px`;
          clonedElement.style.padding = '16px';
          clonedElement.style.margin = '0';

          const rootRect = clonedElement.getBoundingClientRect();
          if (rootRect.width > 0 && rootRect.height > 0) {
            const anchors = clonedElement.querySelectorAll<HTMLAnchorElement>('a[data-pdf-link]');
            anchors.forEach((a) => {
              const url = a.getAttribute('data-pdf-link') || a.getAttribute('href') || '';
              if (!url) return;
              const r = a.getBoundingClientRect();
              if (r.width > 0 && r.height > 0) {
                collectedLinks.push({
                  xRatio: Math.max(0, (r.left - rootRect.left) / rootRect.width),
                  yRatio: Math.max(0, (r.top - rootRect.top) / rootRect.height),
                  wRatio: Math.min(1, r.width / rootRect.width),
                  hRatio: Math.min(1, r.height / rootRect.height),
                  url,
                });
              }
            });
          }
        }
      },
    });
  };

  let canvas: HTMLCanvasElement;
  try {
    canvas = await runCapture(isOffline, !isOffline);
  } catch {
    // Offline/CORS retry: strip external assets so PDF always exports locally
    canvas = await runCapture(true, false);
  }

  // Fallback measurement from live DOM if onclone iframe had zero rects
  if (collectedLinks.length === 0) {
    const liveRoot = element.getBoundingClientRect();
    if (liveRoot.width > 0 && liveRoot.height > 0) {
      const anchors = element.querySelectorAll<HTMLAnchorElement>('a[data-pdf-link]');
      anchors.forEach((a) => {
        const url = a.getAttribute('data-pdf-link') || a.getAttribute('href') || '';
        if (!url) return;
        const r = a.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          collectedLinks.push({
            xRatio: Math.max(0, (r.left - liveRoot.left) / liveRoot.width),
            yRatio: Math.max(0, (r.top - liveRoot.top) / liveRoot.height),
            wRatio: Math.min(1, r.width / liveRoot.width),
            hRatio: Math.min(1, r.height / liveRoot.height),
            url,
          });
        }
      });
    }
  }

  return {canvas, links: collectedLinks};
}

/**
 * Convert a captured canvas into a properly paginated portrait A4 jsPDF document + Blob,
 * embedding any clickable PDF link annotations at their exact scaled coordinates.
 */
export function buildA4PdfFromCanvas(
  canvas: HTMLCanvasElement,
  links: PdfLinkAnnotation[] = []
): {pdf: jsPDF; blob: Blob} {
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
    for (const l of links) {
      pdf.link(
        margin + l.xRatio * printableWidth,
        margin + l.yRatio * imgHeight,
        l.wRatio * printableWidth,
        l.hRatio * imgHeight,
        {url: l.url}
      );
    }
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
      const slicePdfHeight = (sliceHeight * printableWidth) / canvas.width;
      pdf.addImage(sliceData, 'JPEG', margin, margin, printableWidth, slicePdfHeight);

      for (const l of links) {
        const linkTopPx = l.yRatio * canvas.height;
        const linkBottomPx = (l.yRatio + l.hRatio) * canvas.height;
        const sliceBottomPx = positionY + sliceHeight;
        if (linkBottomPx > positionY && linkTopPx < sliceBottomPx) {
          const clippedTop = Math.max(linkTopPx, positionY) - positionY;
          const clippedBottom = Math.min(linkBottomPx, sliceBottomPx) - positionY;
          const yMm = margin + (clippedTop * printableWidth) / canvas.width;
          const hMm = ((clippedBottom - clippedTop) * printableWidth) / canvas.width;
          if (hMm > 0) {
            pdf.link(
              margin + l.xRatio * printableWidth,
              yMm,
              l.wRatio * printableWidth,
              hMm,
              {url: l.url}
            );
          }
        }
      }

      positionY += sliceHeight;
      pageIndex += 1;
    }
  }

  const blob = pdf.output('blob');
  return {pdf, blob};
}

/**
 * Download a Blob reliably on Android Chrome, iOS Safari, PWAs, and desktop browsers (including offline).
 * Keeps the object URL alive for 60s so slower mobile download managers finish reading the PDF completely.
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
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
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
