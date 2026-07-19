export type SourceBox = [number, number, number, number];

export interface HighlightStyle {
  left: string;
  top: string;
  width: string;
  height: string;
}

export function isValidSourceBox(
  bbox: SourceBox | null,
  pageSize: [number, number] | null | undefined,
): bbox is SourceBox {
  if (!bbox || !pageSize) return false;
  const [x0, y0, x1, y1] = bbox;
  const [pageWidth, pageHeight] = pageSize;
  return (
    [x0, y0, x1, y1, pageWidth, pageHeight].every(Number.isFinite) &&
    pageWidth > 0 &&
    pageHeight > 0 &&
    x0 >= 0 &&
    y0 >= 0 &&
    x1 > x0 &&
    y1 > y0 &&
    x1 <= pageWidth &&
    y1 <= pageHeight
  );
}

export function pdfBoxToPercentStyle(bbox: SourceBox, pageSize: [number, number]): HighlightStyle {
  const [x0, y0, x1, y1] = bbox;
  const [pageWidth, pageHeight] = pageSize;
  return {
    left: `${(x0 / pageWidth) * 100}%`,
    top: `${((pageHeight - y1) / pageHeight) * 100}%`,
    width: `${((x1 - x0) / pageWidth) * 100}%`,
    height: `${((y1 - y0) / pageHeight) * 100}%`,
  };
}
