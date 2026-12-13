const numberFormat = new Intl.NumberFormat("nb-NO");
const percentFormat = new Intl.NumberFormat("nb-NO", {
  style: "percent",
  maximumFractionDigits: 1,
});
const dateFormat = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function formatNumber(value: number): string {
  return norwegianNumber(numberFormat.format(value));
}

export function formatPercent(value: number): string {
  return norwegianNumber(percentFormat.format(value));
}

const wholePercentFormat = new Intl.NumberFormat("nb-NO", {
  style: "percent",
  maximumFractionDigits: 0,
});

/** Andel uten desimal, som «53 %». */
export function formatWholePercent(value: number): string {
  return norwegianNumber(wholePercentFormat.format(value));
}

const volumeFormat = new Intl.NumberFormat("nb-NO", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const shortDateFormat = new Intl.DateTimeFormat("nb-NO", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function formatVolume(value: number): string {
  return norwegianNumber(volumeFormat.format(value));
}

/**
 * Sørger for norsk desimal (komma). Noen motorer faller tilbake til en-US
 * for nb-NO og gir da «299.6» i stedet for «299,6».
 */
export function norwegianNumber(formatted: string): string {
  // 1,815.9 → 1 815,9
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(formatted)) {
    return formatted.replace(/,/g, "\u00a0").replace(/\./, ",");
  }
  // 299.6 → 299,6 (behold evt. % eller annen suffiks)
  return formatted.replace(/(^-?\d+)\.(\d+)/, "$1,$2");
}

/** 2025-12-31 blir 31.12.2025. */
export function formatShortDate(isoDate: string): string {
  const date = new Date(`${isoDate.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return shortDateFormat.format(date);
}

export function formatUpdated(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return dateFormat.format(date);
}
