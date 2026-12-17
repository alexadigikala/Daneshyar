export interface PdfExportOptions {
  element: HTMLElement;
  fileName: string;
  headerTitle?: string;
  headerSubtitle?: string;
  hideHeader?: boolean;
  hideFooterOnFirstPage?: boolean;
  showBrandPrefix?: boolean;
  onProgress?: (completedBlocks: number, totalBlocks: number) => void;
}

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MARGIN_X_MM = 14;
const HEADER_TOP_MM = 16;
const FOOTER_BOTTOM_MM = 15;
const CONTENT_WIDTH_MM = A4_WIDTH_MM - MARGIN_X_MM * 2;
const USABLE_HEIGHT_MM = A4_HEIGHT_MM - HEADER_TOP_MM - FOOTER_BOTTOM_MM;
const STAGE_WIDTH_PX = 760;

function sanitizeFileName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, "_")
    .slice(0, 64);
  return `${cleaned || "danesh-yar-notes"}.pdf`;
}

function toPersianDigits(num: number): string {
  const digits = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  return String(num).replace(/\d/g, (d) => digits[Number(d)] ?? d);
}

/**
 * Finds a clean blank horizontal scanline within ±searchWindowPx around targetY
 * so tall multi-page text blocks never get sliced mid-character or mid-fraction.
 */
function findCleanRowCut(
  canvas: HTMLCanvasElement,
  targetY: number,
  minY: number,
  searchWindowPx = 68
): number {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return targetY;

  const width = canvas.width;
  const startScan = Math.max(minY + 40, targetY - searchWindowPx);
  const endScan = Math.min(canvas.height - 8, targetY + Math.floor(searchWindowPx / 3));

  if (startScan >= endScan) return targetY;

  const bandHeight = endScan - startScan + 1;
  const data = ctx.getImageData(0, startScan, width, bandHeight).data;

  // Prefer the lowest clean horizontal blank row near targetY
  for (let row = bandHeight - 1; row >= 0; row--) {
    let hasInk = false;
    const rowOffset = row * width * 4;
    // Sample every 2px horizontally for speed
    for (let x = 0; x < width; x += 2) {
      const idx = rowOffset + x * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
      if (luminance < 226) {
        hasInk = true;
        break;
      }
    }
    if (!hasInk) {
      return startScan + row;
    }
  }

  return targetY;
}

/**
 * Renders crisp RTL Persian running header/footer strips using native browser 2D Canvas.
 */
function createPageChromeDataUrl(
  kind: "header" | "footer",
  leftText: string,
  rightText: string
): string {
  const width = 1400;
  const height = 64;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  if (kind === "header") {
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, height - 4);
    ctx.lineTo(width, height - 4);
    ctx.stroke();

    ctx.fillStyle = "#0F4C81";
    ctx.font = '700 22px "Vazirmatn Variable", "Vazirmatn", sans-serif';
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillText(rightText, width - 4, 28);

    ctx.fillStyle = "#64748b";
    ctx.font = '500 20px "Vazirmatn Variable", "Vazirmatn", sans-serif';
    ctx.textAlign = "left";
    ctx.direction = "rtl";
    ctx.fillText(leftText, 4, 28);
  } else {
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(width, 6);
    ctx.stroke();

    ctx.fillStyle = "#475569";
    ctx.font = '500 20px "Vazirmatn Variable", "Vazirmatn", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillText(rightText, width / 2, 38);
  }

  return canvas.toDataURL("image/png");
}

function cropCanvasSlice(
  source: HTMLCanvasElement,
  startY: number,
  endY: number
): HTMLCanvasElement {
  const slice = document.createElement("canvas");
  slice.width = source.width;
  slice.height = Math.max(1, endY - startY);
  const ctx = slice.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, slice.width, slice.height);
    ctx.drawImage(
      source,
      0,
      startY,
      source.width,
      slice.height,
      0,
      0,
      slice.width,
      slice.height
    );
  }
  return slice;
}

export async function exportElementToPdf({
  element,
  fileName,
  headerTitle = "جزوه درسی دانش‌یار",
  headerSubtitle = "",
  hideHeader = false,
  hideFooterOnFirstPage = false,
  showBrandPrefix = true,
  onProgress,
}: PdfExportOptions): Promise<void> {
  if (typeof document === "undefined") return;

  const [{ jsPDF }, { domToCanvas }] = await Promise.all([
    import("jspdf"),
    import("modern-screenshot"),
  ]);

  await Promise.allSettled([
    document.fonts.ready,
    document.fonts.load('400 16px "KaTeX_Main"'),
    document.fonts.load('italic 400 16px "KaTeX_Math"'),
    document.fonts.load('400 16px "KaTeX_Size1"'),
    document.fonts.load('400 16px "KaTeX_Size2"'),
    document.fonts.load('400 16px "KaTeX_AMS"'),
  ]);

  // Build an isolated desktop-width A4 stage offscreen so mobile viewports produce crisp A4 documents
  const stage = document.createElement("div");
  stage.setAttribute("aria-hidden", "true");
  stage.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    transform: translate3d(-15000px, 0, 0);
    width: ${STAGE_WIDTH_PX}px;
    background: #ffffff;
    color: #0f172a;
    direction: rtl;
    z-index: -9999;
    pointer-events: none;
    padding: 0;
    margin: 0;
  `;

  const clone = element.cloneNode(true) as HTMLElement;
  clone.classList.add("pdf-export-stage");
  clone.style.width = `${STAGE_WIDTH_PX}px`;
  clone.style.maxWidth = `${STAGE_WIDTH_PX}px`;
  clone.style.border = "none";
  clone.style.borderRadius = "0";
  clone.style.boxShadow = "none";
  clone.style.padding = "12px 10px";
  clone.style.margin = "0";
  clone.style.backgroundColor = "#ffffff";

  clone.querySelectorAll(".no-print").forEach((node) => node.remove());

  stage.appendChild(clone);
  document.body.appendChild(stage);

  try {
    // Allow layout & fonts to settle inside the A4 stage
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    // Auto-fit any display equations wider than their A4 card container so nothing clips horizontally
    clone.querySelectorAll<HTMLElement>(".katex-display").forEach((displayEl) => {
      const inner = displayEl.querySelector<HTMLElement>(".katex");
      if (!inner) return;
      const availWidth = displayEl.clientWidth - 12;
      const actualWidth = inner.scrollWidth;
      if (availWidth > 120 && actualWidth > availWidth) {
        const scale = Math.max(0.68, availWidth / actualWidth);
        inner.style.fontSize = `${(scale * 1.04).toFixed(3)}em`;
      }
    });

    // Lock crisp fraction bars and top-aligned SVG vector arrows for rasterized PDF output
    clone.querySelectorAll<HTMLElement>(".katex .mfrac .frac-line").forEach((bar) => {
      bar.style.borderBottomStyle = "solid";
      bar.style.borderBottomColor = "#0f172a";
      const currentW = parseFloat(window.getComputedStyle(bar).borderBottomWidth || "0");
      if (!Number.isFinite(currentW) || currentW < 1) {
        bar.style.borderBottomWidth = "1px";
      }
    });
    clone.querySelectorAll<SVGElement>(".katex svg").forEach((svgEl) => {
      svgEl.style.fill = "#0f172a";
      svgEl.style.stroke = "#0f172a";
    });
    // Wait for all embedded images inside the A4 stage to finish decoding before rasterizing
    const imgs = Array.from(clone.querySelectorAll<HTMLImageElement>("img"));
    if (imgs.length > 0) {
      await Promise.allSettled(
        imgs.map((img) => {
          if (img.complete && img.naturalWidth > 0) {
            return typeof img.decode === "function"
              ? img.decode().catch(() => {})
              : Promise.resolve();
          }
          return new Promise<void>((resolve) => {
            const done = () => resolve();
            img.addEventListener("load", done, { once: true });
            img.addEventListener("error", done, { once: true });
            window.setTimeout(done, 4500);
          });
        })
      );
    }

    await new Promise((r) => requestAnimationFrame(r));

    const rawBlocks = Array.from(
      clone.querySelectorAll<HTMLElement>("[data-pdf-block]")
    );
    const blocks =
      rawBlocks.length > 0
        ? rawBlocks
        : (Array.from(clone.children) as HTMLElement[]);

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });

    const topMarginMm = hideHeader ? 14 : HEADER_TOP_MM;
    const usableHeightMm = A4_HEIGHT_MM - topMarginMm - FOOTER_BOTTOM_MM;
    let cursorY = topMarginMm;
    const blockGapMm = 4.2;

    const addNewPage = () => {
      pdf.addPage();
      cursorY = topMarginMm;
    };

    for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
      const block = blocks[bIdx];
      if (onProgress) {
        onProgress(bIdx + 1, blocks.length);
      }
      if (bIdx % 3 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
      if (block.offsetHeight < 2) continue;

      const breakAttr = block.getAttribute("data-pdf-page-break") || "";
      if (
        (breakAttr === "before" || breakAttr === "both") &&
        cursorY > topMarginMm + 2
      ) {
        addNewPage();
      }

      const blockCanvas = await domToCanvas(block, {
        scale: 2,
        backgroundColor: "#ffffff",
        maximumCanvasSize: 8192,
      });

      if (blockCanvas.width === 0 || blockCanvas.height === 0) continue;

      const pxPerMm = blockCanvas.width / CONTENT_WIDTH_MM;
      const blockHeightMm = blockCanvas.height / pxPerMm;
      const remainingMm = topMarginMm + usableHeightMm - cursorY;

      // Case 1: Block fits cleanly on current page
      if (blockHeightMm <= remainingMm) {
        const imgData = blockCanvas.toDataURL("image/png");
        pdf.addImage(
          imgData,
          "PNG",
          MARGIN_X_MM,
          cursorY,
          CONTENT_WIDTH_MM,
          blockHeightMm,
          undefined,
          "FAST"
        );
        cursorY += blockHeightMm + blockGapMm;
        if (breakAttr === "after" || breakAttr === "both") {
          if (bIdx < blocks.length - 1) addNewPage();
        }
        continue;
      }

      // Case 2: Block fits whole on a fresh page -> move to next page intact
      if (blockHeightMm <= usableHeightMm) {
        addNewPage();
        const imgData = blockCanvas.toDataURL("image/png");
        pdf.addImage(
          imgData,
          "PNG",
          MARGIN_X_MM,
          cursorY,
          CONTENT_WIDTH_MM,
          blockHeightMm,
          undefined,
          "FAST"
        );
        cursorY += blockHeightMm + blockGapMm;
        if (breakAttr === "after" || breakAttr === "both") {
          if (bIdx < blocks.length - 1) addNewPage();
        }
        continue;
      }

      // Case 3: Huge block taller than 1 full page -> slice cleanly along blank white scanlines
      let currentPixelY = 0;
      while (currentPixelY < blockCanvas.height) {
        const availMm = topMarginMm + usableHeightMm - cursorY;
        if (availMm < 36) {
          addNewPage();
        }
        const sliceMaxMm = topMarginMm + usableHeightMm - cursorY;
        const idealSlicePx = Math.floor(sliceMaxMm * pxPerMm);
        let nextPixelY = Math.min(blockCanvas.height, currentPixelY + idealSlicePx);

        if (nextPixelY < blockCanvas.height) {
          nextPixelY = findCleanRowCut(
            blockCanvas,
            nextPixelY,
            currentPixelY,
            72
          );
        }

        const sliceCanvas = cropCanvasSlice(blockCanvas, currentPixelY, nextPixelY);
        const sliceMm = sliceCanvas.height / pxPerMm;
        pdf.addImage(
          sliceCanvas.toDataURL("image/png"),
          "PNG",
          MARGIN_X_MM,
          cursorY,
          CONTENT_WIDTH_MM,
          sliceMm,
          undefined,
          "FAST"
        );

        currentPixelY = nextPixelY;
        if (currentPixelY < blockCanvas.height) {
          addNewPage();
        } else {
          cursorY += sliceMm + blockGapMm;
        }
      }
      if ((breakAttr === "after" || breakAttr === "both") && bIdx < blocks.length - 1) {
        addNewPage();
      }
    }

    // Stamp crisp Persian running headers (optional) & minimalist page numbers
    const totalPages = pdf.getNumberOfPages();
    const resolvedHeaderRight = showBrandPrefix
      ? `دانش‌یار · ${headerTitle.slice(0, 46)}`
      : headerTitle.slice(0, 56);
    const headerImg = hideHeader
      ? ""
      : createPageChromeDataUrl(
          "header",
          headerSubtitle.slice(0, 48),
          resolvedHeaderRight
        );

    for (let page = 1; page <= totalPages; page++) {
      pdf.setPage(page);
      if (headerImg) {
        pdf.addImage(
          headerImg,
          "PNG",
          MARGIN_X_MM,
          5.5,
          CONTENT_WIDTH_MM,
          8.3,
          undefined,
          "FAST"
        );
      }
      if (hideFooterOnFirstPage && page === 1) {
        continue;
      }
      const footerImg = createPageChromeDataUrl(
        "footer",
        "",
        hideHeader
          ? `${toPersianDigits(page)}`
          : `صفحه ${toPersianDigits(page)} از ${toPersianDigits(totalPages)}`
      );
      if (footerImg) {
        pdf.addImage(
          footerImg,
          "PNG",
          MARGIN_X_MM,
          A4_HEIGHT_MM - 12.5,
          CONTENT_WIDTH_MM,
          8.3,
          undefined,
          "FAST"
        );
      }
    }

    const finalName = sanitizeFileName(fileName);
    const pdfBlob = pdf.output("blob");
    const url = URL.createObjectURL(pdfBlob);
    const link = document.createElement("a");
    link.href = url;
    link.download = finalName;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } finally {
    if (stage.parentNode) {
      stage.parentNode.removeChild(stage);
    }
  }
}
