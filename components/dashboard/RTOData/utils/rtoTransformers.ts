/**
 * RTO Data Transformation Utilities
 * Reusable functions for aggregation, market share, ranking, etc.
 */

export const BRANDS = [
  "REVOLT",
  "OLA",
  "ATHER",
  "BAJAJ",
  "TVS",
  "OBEN",
  "ULTRAVIOLETTE",
] as const;

export type Brand = (typeof BRANDS)[number];

export const BRAND_COLORS: Record<Brand, string> = {
  REVOLT: "#EF6C4A",
  OLA: "#5DADE2",
  ATHER: "#2BA8A2",
  BAJAJ: "#FFD23F",
  TVS: "#27AE60",
  OBEN: "#9B59B6",
  ULTRAVIOLETTE: "#3CC4BD",
};

export interface RTORecord {
  state: string;
  rto: string;
  [key: string]: string;
}

export interface ProcessedRTORecord {
  state: string;
  rto: string;
  REVOLT: number;
  OLA: number;
  ATHER: number;
  BAJAJ: number;
  TVS: number;
  OBEN: number;
  ULTRAVIOLETTE: number;
  totalMarket: number;
  revoltMarketShare: number;
}

export interface StateAggregation {
  state: string;
  REVOLT: number;
  OLA: number;
  ATHER: number;
  BAJAJ: number;
  TVS: number;
  OBEN: number;
  ULTRAVIOLETTE: number;
  totalMarket: number;
  revoltMarketShare: number;
}

export interface BrandTotal {
  brand: Brand;
  total: number;
  percentage: number;
}

/**
 * Process raw API data into typed records with numeric values
 */
export function processRTOData(
  data: RTORecord[],
  suffix: "CM" | "YTD"
): ProcessedRTORecord[] {
  return data.map((row) => {
    const revolt = Number(row[`REVOLT_${suffix}`] || 0);
    const ola = Number(row[`OLA_${suffix}`] || 0);
    const ather = Number(row[`ATHER_${suffix}`] || 0);
    const bajaj = Number(row[`BAJAJ_${suffix}`] || 0);
    const tvs = Number(row[`TVS_${suffix}`] || 0);
    const oben = Number(row[`OBEN_${suffix}`] || 0);
    const ultraviolette = Number(row[`ULTRAVIOLETTE_${suffix}`] || 0);
    const totalMarket = revolt + ola + ather + bajaj + tvs + oben + ultraviolette;
    const revoltMarketShare = totalMarket > 0 ? (revolt / totalMarket) * 100 : 0;

    return {
      state: row.state?.trim() || "Unknown",
      rto: row.rto?.trim() || "Unknown",
      REVOLT: revolt,
      OLA: ola,
      ATHER: ather,
      BAJAJ: bajaj,
      TVS: tvs,
      OBEN: oben,
      ULTRAVIOLETTE: ultraviolette,
      totalMarket,
      revoltMarketShare,
    };
  });
}

/**
 * Calculate brand-wise totals across all RTOs
 */
export function getBrandTotals(data: ProcessedRTORecord[]): BrandTotal[] {
  const totals: Record<Brand, number> = {
    REVOLT: 0,
    OLA: 0,
    ATHER: 0,
    BAJAJ: 0,
    TVS: 0,
    OBEN: 0,
    ULTRAVIOLETTE: 0,
  };

  data.forEach((row) => {
    BRANDS.forEach((brand) => {
      totals[brand] += row[brand];
    });
  });

  const grandTotal = Object.values(totals).reduce((a, b) => a + b, 0);

  return BRANDS.map((brand) => ({
    brand,
    total: totals[brand],
    percentage: grandTotal > 0 ? (totals[brand] / grandTotal) * 100 : 0,
  })).sort((a, b) => b.total - a.total);
}

/**
 * Aggregate data by state
 */
export function aggregateByState(data: ProcessedRTORecord[]): StateAggregation[] {
  const stateMap: Record<string, StateAggregation> = {};

  data.forEach((row) => {
    if (!stateMap[row.state]) {
      stateMap[row.state] = {
        state: row.state,
        REVOLT: 0,
        OLA: 0,
        ATHER: 0,
        BAJAJ: 0,
        TVS: 0,
        OBEN: 0,
        ULTRAVIOLETTE: 0,
        totalMarket: 0,
        revoltMarketShare: 0,
      };
    }
    const s = stateMap[row.state];
    BRANDS.forEach((brand) => {
      s[brand] += row[brand];
    });
    s.totalMarket += row.totalMarket;
  });

  // Calculate market share for each state
  Object.values(stateMap).forEach((s) => {
    s.revoltMarketShare = s.totalMarket > 0 ? (s.REVOLT / s.totalMarket) * 100 : 0;
  });

  return Object.values(stateMap).sort((a, b) => b.totalMarket - a.totalMarket);
}

/**
 * Get top performing state by REVOLT registrations
 */
export function getTopState(data: ProcessedRTORecord[]): string {
  const states = aggregateByState(data);
  if (states.length === 0) return "N/A";
  const top = states.sort((a, b) => b.REVOLT - a.REVOLT)[0];
  return top.state;
}

/**
 * Get top performing RTO by REVOLT registrations
 */
export function getTopRTO(data: ProcessedRTORecord[]): string {
  if (data.length === 0) return "N/A";
  const sorted = [...data].sort((a, b) => b.REVOLT - a.REVOLT);
  return sorted[0].rto;
}

/**
 * Get highest competitor brand (excluding REVOLT)
 */
export function getHighestCompetitor(data: ProcessedRTORecord[]): Brand {
  const totals = getBrandTotals(data);
  const competitor = totals.find((t) => t.brand !== "REVOLT");
  return competitor?.brand || "OLA";
}

/**
 * Get REVOLT ranking among all brands
 */
export function getRevoltRanking(data: ProcessedRTORecord[]): number {
  const totals = getBrandTotals(data);
  const idx = totals.findIndex((t) => t.brand === "REVOLT");
  return idx + 1;
}

/**
 * Get competitor gap analysis (difference between REVOLT and each competitor)
 */
export function getCompetitorGap(data: ProcessedRTORecord[]): { brand: Brand; gap: number; ahead: boolean }[] {
  const totals = getBrandTotals(data);
  const revoltTotal = totals.find((t) => t.brand === "REVOLT")?.total || 0;

  return totals
    .filter((t) => t.brand !== "REVOLT")
    .map((t) => ({
      brand: t.brand,
      gap: revoltTotal - t.total,
      ahead: revoltTotal >= t.total,
    }));
}

/**
 * Get overall market share for REVOLT
 */
export function getOverallMarketShare(data: ProcessedRTORecord[]): number {
  const totalRevolt = data.reduce((sum, r) => sum + r.REVOLT, 0);
  const totalMarket = data.reduce((sum, r) => sum + r.totalMarket, 0);
  return totalMarket > 0 ? (totalRevolt / totalMarket) * 100 : 0;
}

/**
 * Export data to CSV
 */
export function exportToCSV(data: ProcessedRTORecord[], filename: string): void {
  const headers = ["State", "RTO", ...BRANDS, "Total Market", "REVOLT Market Share %"];
  const rows = data.map((row) => [
    row.state,
    row.rto,
    ...BRANDS.map((b) => row[b].toString()),
    row.totalMarket.toString(),
    row.revoltMarketShare.toFixed(2),
  ]);

  const csvContent = [headers.join(","), ...rows.map((r) => r.map((v) => `"${v}"`).join(","))].join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}
