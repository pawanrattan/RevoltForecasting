"use client";

import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import Chart from "chart.js/auto";
import { fmtN } from "./shared";
import apiClient from "@/lib/apiClient";

// --- Types -------------------------------------------------------------------

interface RetailRecord {
  month: number;
  year: number;
  count: number;
  model: string;
  color: string;
}

interface RegistrationRecord {
  year: number;
  month: string;
  count: string;
}

interface ApiResponse {
  retailData: RetailRecord[];
  lastYearRetailData: RetailRecord[];
  registrationData: RegistrationRecord[];
}

// --- Forecast Types ----------------------------------------------------------

interface ForecastScenario {
  bear: number;
  base: number;
  bull: number;
}

/** A numeric metric accompanied by a human-readable explanation (new API shape) */
interface ValueWithExplanation {
  value: number;
  explanation: string;
}

/** total_forecasted_sales now carries an explanation alongside the scenarios */
interface TotalForecast extends ForecastScenario {
  explanation?: string;
}

interface UpcomingFestival {
  name: string;
  expected_impact: string;
  affected_regions: string[];
}

interface StateForecast {
  state: string;
  forecasted_sales: ForecastScenario;
  growth_trend: string;
  confidence_level: string;
  explanation?: string;
  last_year_sales?: number;
}

interface ModelForecast {
  model: string;
  forecasted_sales: ForecastScenario;
  market_share_percentage: number;
  growth_trend: string;
  explanation?: string;
  last_year_sales?: number;
}

interface ColorForecast {
  color: string;
  forecasted_sales: ForecastScenario;
  popularity_rank: number;
  demand_trend: string;
  explanation?: string;
  last_year_sales?: number;
}

interface ModelColorCombo {
  model: string;
  color: string;
  forecasted_sales: ForecastScenario;
  percentage_of_model_total: number;
  explanation?: string;
  last_year_sales?: number;
}

interface ProductionRec {
  model: string;
  color: string;
  recommended_quantity: ForecastScenario;
  buffer_stock_percentage: number;
  priority: string;
  explanation?: string;
}

interface DemandForecast {
  prediction_model: string;
  forecast_period: { month: string; year: number };
  total_forecasted_sales: TotalForecast;
  yoy_growth_percentage: ValueWithExplanation;
  mom_growth_percentage: ValueWithExplanation;
  festival_impact_multiplier: ValueWithExplanation;
  upcoming_festivals: UpcomingFestival[];
  state_wise_forecast: StateForecast[];
  model_wise_forecast: ModelForecast[];
  color_wise_forecast: ColorForecast[];
  model_color_combinations: ModelColorCombo[];
  recommended_production_quantities: ProductionRec[];
  confidence_score: ValueWithExplanation;
  key_assumptions: string[];
  risk_factors: string[];
  // New fields from the updated API
  last_year_sales?: ValueWithExplanation;
  yoy_growth_revolt_sales?: ValueWithExplanation;
  mom_growth_percentage_revolt_sales?: ValueWithExplanation;
}

interface MonthlyAggregate {
  month: number;
  year: number;
  total: number;
  label: string;
  fyLabel: string; // e.g. "Apr", "May" ... in FY order
}

interface FYPeriod {
  label: string; // "FY 2025-26"
  startYear: number; // 2025
  endYear: number; // 2026
}

// --- Constants ---------------------------------------------------------------

const MONTH_NAMES = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Financial Year month order: Apr(4) = Mar(3)
const FY_MONTH_ORDER = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];
const FY_MONTH_LABELS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];

// --- Utility Functions -------------------------------------------------------

/** Get FY label from a given month/year. e.g. month=4,year=2025 = "FY 2025-26" */
function getFYLabel(month: number, year: number): string {
  if (month >= 4) return `FY ${year}-${String(year + 1).slice(2)}`;
  return `FY ${year - 1}-${String(year).slice(2)}`;
}

/** Get FY sort key (for sorting months within FY). Apr=0, May=1 ... Mar=11 */
function getFYSortKey(month: number): number {
  return FY_MONTH_ORDER.indexOf(month);
}

/** Generate available FY options - only Current FY and Last FY */
function getAvailableFYs(): FYPeriod[] {
  const current = getCurrentFY();
  const previous: FYPeriod = {
    label: `FY ${current.startYear - 1}-${String(current.startYear).slice(2)}`,
    startYear: current.startYear - 1,
    endYear: current.startYear,
  };
  return [current, previous];
}

/** Get current FY based on today's date */
function getCurrentFY(): FYPeriod {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const startYear = month >= 4 ? year : year - 1;
  return { label: `FY ${startYear}-${String(startYear + 1).slice(2)}`, startYear, endYear: startYear + 1 };
}

/** Filter retail data by FY period */
function filterByFY(data: RetailRecord[], fy: FYPeriod): RetailRecord[] {
  return data.filter(r => {
    if (r.month >= 4) return r.year === fy.startYear;
    return r.year === fy.endYear;
  });
}

/** Aggregate retail data by month */
function aggregateByMonth(data: RetailRecord[]): MonthlyAggregate[] {
  const map = new Map<string, MonthlyAggregate>();
  data.forEach((r) => {
    const key = `${r.year}-${r.month}`;
    if (!map.has(key)) {
      map.set(key, {
        month: r.month,
        year: r.year,
        total: 0,
        label: `${MONTH_SHORT[r.month - 1]} ${String(r.year).slice(2)}`,
        fyLabel: MONTH_SHORT[r.month - 1],
      });
    }
    map.get(key)!.total += r.count;
  });
  // Sort by FY order
  return Array.from(map.values()).sort((a, b) => {
    const aKey = getFYSortKey(a.month) + (a.year * 100);
    const bKey = getFYSortKey(b.month) + (b.year * 100);
    // Sort by actual date
    if (a.year !== b.year) return a.year - b.year;
    return a.month - b.month;
  });
}

/** Sort monthly aggregates in FY order (Apr first) */
function sortInFYOrder(data: MonthlyAggregate[]): MonthlyAggregate[] {
  return [...data].sort((a, b) => getFYSortKey(a.month) - getFYSortKey(b.month));
}

function getGrowthPct(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return +((current - previous) / previous * 100).toFixed(1);
}

/** Build a human-readable month-range label from monthly aggregates, e.g. "Apr 25 - Jun 25" */
function monthRangeLabel(months: MonthlyAggregate[]): string {
  if (!months || months.length === 0) return "No data";
  const chrono = [...months].sort((a, b) => (a.year - b.year) || (a.month - b.month));
  const first = chrono[0];
  const last = chrono[chrono.length - 1];
  const fmt = (m: MonthlyAggregate) => `${MONTH_SHORT[m.month - 1]} ${String(m.year).slice(2)}`;
  return first.month === last.month && first.year === last.year ? fmt(first) : `${fmt(first)} - ${fmt(last)}`;
}

/** Get Vahan registration count for a specific month/year */
function getVahanForMonth(registrationData: RegistrationRecord[], year: number, month: number): number {
  const monthName = MONTH_NAMES[month - 1];
  const match = registrationData.find((r) => r.year === year && r.month === monthName);
  return match ? parseInt(match.count) : 0;
}

/** Get FY quarter (Q1=Apr-Jun, Q2=Jul-Sep, Q3=Oct-Dec, Q4=Jan-Mar) */
function getFYQuarter(month: number): number {
  if (month >= 4 && month <= 6) return 1;
  if (month >= 7 && month <= 9) return 2;
  if (month >= 10 && month <= 12) return 3;
  return 4; // Jan-Mar
}

// --- FY Selector Component --------------------------------------------------

function FYSelector({ options, selected, onChange }: { options: FYPeriod[]; selected: FYPeriod; onChange: (fy: FYPeriod) => void }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span style={{ fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1 }}>Financial Year</span>
      <select
        value={selected.startYear}
        onChange={(e) => {
          const fy = options.find(o => o.startYear === Number(e.target.value));
          if (fy) onChange(fy);
        }}
        style={{
          background: "var(--card)",
          border: "1px solid var(--border)",
          borderRadius: 8,
          color: "var(--text)",
          padding: "8px 14px",
          fontSize: 13,
          fontFamily: "Barlow Condensed, sans-serif",
          fontWeight: 700,
          cursor: "pointer",
          outline: "none",
          letterSpacing: 0.5,
        }}
      >
        {options.map(fy => (
          <option key={fy.startYear} value={fy.startYear}>{fy.label}</option>
        ))}
      </select>
    </div>
  );
}

// --- Main Component ----------------------------------------------------------

export default function BikeSalesForecastingTab() {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [forecast, setForecast] = useState<DemandForecast | null>(null);
  const [nextForecast, setNextForecast] = useState<DemandForecast | null>(null);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const [activeForecastMonth, setActiveForecastMonth] = useState<"current" | "next">("current");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<"vahan" | "forecast">("forecast");
  const [selectedFY, setSelectedFY] = useState<FYPeriod>(getCurrentFY());

  // Chart refs
  const vahanFYCompareRef = useRef<HTMLCanvasElement>(null);
  const marketShareRef = useRef<HTMLCanvasElement>(null);
  // Forecast chart refs
  const forecastVsActualRef = useRef<HTMLCanvasElement>(null);

  // Chart instances
  const chartInstances = useRef<Record<string, Chart | null>>({});

  // Fetch data
  useEffect(() => {
    const fetchData = async () => {
      try {
        setIsLoading(true);
        const today = new Date().toISOString().split("T")[0];
        const res = await apiClient.get(`/api/leads/forecasts/SalesSummary?date=${today}`);
        setData(res.data);
        setError(null);
      } catch (err: any) {
        console.error("Error fetching sales data:", err);
        setError("Failed to load sales data. Please try again.");
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, []);

  // Lazy fetch forecast on demand (when forecast tab opens)
  useEffect(() => {
    // NOTE: next-month (July) forecast guard disabled — only checking current forecast.
    if (activeSubTab !== "forecast" || forecast || forecastLoading) return;
    const fetchForecast = async () => {
      try {
        setForecastLoading(true);
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, "0");
        const dd = String(today.getDate()).padStart(2, "0");
        const todayStr = `${yyyy}-${mm}-${dd}`;
        // --- July / next-month forecast logic (commented out, do not delete) ---
        // // Next month: first day of next month (build manually to avoid timezone issues)
        // const nextMonth = today.getMonth() + 2; // 1-indexed next month
        // const nextYear = nextMonth > 12 ? yyyy + 1 : yyyy;
        // const nextMonthNorm = nextMonth > 12 ? 1 : nextMonth;
        // const nextMonthStr = `${nextYear}-${String(nextMonthNorm).padStart(2, "0")}-01`;

        // const [currRes, nextRes] = await Promise.all([
        //   apiClient.get(`/api/leads/forecasts/demandForecast?date=${todayStr}`),
        //   apiClient.get(`/api/leads/forecasts/demandForecast?date=${nextMonthStr}`),
        // ]);
        // setForecast(currRes.data);
        // setNextForecast(nextRes.data);
        // --- end July / next-month forecast logic ---

        const currRes = await apiClient.get(`/api/leads/forecasts/demandForecast?date=${todayStr}`);
        setForecast(currRes.data);
        setForecastError(null);
      } catch (err: any) {
        console.error("Error fetching forecast:", err);
        setForecastError("Failed to load forecast data. Please try again.");
      } finally {
        setForecastLoading(false);
      }
    };
    fetchForecast();
  }, [activeSubTab, forecast, nextForecast, forecastLoading]);

  const refreshForecast = useCallback(async () => {
    try {
      setForecastLoading(true);
      const today = new Date();
      const yyyy = today.getFullYear();
      const mm = String(today.getMonth() + 1).padStart(2, "0");
      const dd = String(today.getDate()).padStart(2, "0");
      const todayStr = `${yyyy}-${mm}-${dd}`;
      // --- July / next-month forecast logic (commented out, do not delete) ---
      // const nextMonth = today.getMonth() + 2;
      // const nextYear = nextMonth > 12 ? yyyy + 1 : yyyy;
      // const nextMonthNorm = nextMonth > 12 ? 1 : nextMonth;
      // const nextMonthStr = `${nextYear}-${String(nextMonthNorm).padStart(2, "0")}-01`;

      // const [currRes, nextRes] = await Promise.all([
      //   apiClient.get(`/api/leads/forecasts/demandForecast?date=${todayStr}&refresh=true`),
      //   apiClient.get(`/api/leads/forecasts/demandForecast?date=${nextMonthStr}&refresh=true`),
      // ]);
      // setForecast(currRes.data);
      // setNextForecast(nextRes.data);
      // --- end July / next-month forecast logic ---

      const currRes = await apiClient.get(`/api/leads/forecasts/demandForecast?date=${todayStr}&refresh=true`);
      setForecast(currRes.data);
      setForecastError(null);
    } catch (err: any) {
      console.error("Error refreshing forecast:", err);
      setForecastError("Failed to refresh forecast. Please try again.");
    } finally {
      setForecastLoading(false);
    }
  }, []);

  // Available FY options
  const availableFYs = useMemo(() => {
    return getAvailableFYs();
  }, []);

  // Previous FY for comparison
  const previousFY = useMemo((): FYPeriod => ({
    label: `FY ${selectedFY.startYear - 1}-${String(selectedFY.startYear).slice(2)}`,
    startYear: selectedFY.startYear - 1,
    endYear: selectedFY.startYear,
  }), [selectedFY]);

  // --- Derived Data (FY-based) ----------------------------------------------

  const derivedData = useMemo(() => {
    if (!data) return null;

    const allRetail = [...data.retailData, ...data.lastYearRetailData];

    // Filter data for selected FY and previous FY
    const currentFYData = filterByFY(allRetail, selectedFY);
    const prevFYData = filterByFY(allRetail, previousFY);

    // Monthly aggregates
    const currentFYMonthly = sortInFYOrder(aggregateByMonth(currentFYData));
    const prevFYMonthly = sortInFYOrder(aggregateByMonth(prevFYData));

    // FY totals (FYTD)
    const currentFYTD = currentFYMonthly.reduce((sum, m) => sum + m.total, 0);
    const prevFYTD = prevFYMonthly.reduce((sum, m) => sum + m.total, 0);
    const fytdGrowth = getGrowthPct(currentFYTD, prevFYTD);

    // Last 3 months (most recent months in current FY data)
    const chronoSorted = aggregateByMonth(currentFYData); // chronological order
    const last3Current = chronoSorted.slice(-3);
    const last3MomGrowth = last3Current.map((m, i) => {
      if (i === 0) return { ...m, growth: 0 };
      return { ...m, growth: getGrowthPct(m.total, last3Current[i - 1].total) };
    });

    // Peak and lowest months within selected FY
    const peakMonth = currentFYMonthly.length > 0 
      ? currentFYMonthly.reduce((max, m) => m.total > max.total ? m : max, currentFYMonthly[0])
      : null;
    const lowestMonth = currentFYMonthly.length > 0
      ? currentFYMonthly.reduce((min, m) => m.total < min.total ? m : min, currentFYMonthly[0])
      : null;

    // Latest month (most recent data point)
    const latestMonth = chronoSorted.length > 0 ? chronoSorted[chronoSorted.length - 1] : null;
    const prevMonthData = chronoSorted.length > 1 ? chronoSorted[chronoSorted.length - 2] : null;
    const momGrowth = latestMonth && prevMonthData ? getGrowthPct(latestMonth.total, prevMonthData.total) : 0;

    // FY-over-FY for latest month
    const prevFYSameMonth = prevFYMonthly.find(m => m.month === latestMonth?.month);
    const foyGrowth = latestMonth && prevFYSameMonth ? getGrowthPct(latestMonth.total, prevFYSameMonth.total) : 0;

    // Vahan data mapped to FY (registrationData now comes in FY order: APR=MAR)
    const vahanCurrentFY = data.registrationData.filter(r => {
      if (r.month === "APR" || r.month === "MAY" || r.month === "JUN" || r.month === "JUL" ||
          r.month === "AUG" || r.month === "SEP" || r.month === "OCT" || r.month === "NOV" || r.month === "DEC") {
        return r.year === selectedFY.startYear;
      }
      // JAN, FEB, MAR
      return r.year === selectedFY.endYear;
    });

    const vahanPrevFY = data.registrationData.filter(r => {
      if (r.month === "APR" || r.month === "MAY" || r.month === "JUN" || r.month === "JUL" ||
          r.month === "AUG" || r.month === "SEP" || r.month === "OCT" || r.month === "NOV" || r.month === "DEC") {
        return r.year === previousFY.startYear;
      }
      return r.year === previousFY.endYear;
    });

    // Market share estimation per month (Revolt sales / Vahan total * 100)
    const marketShareData = currentFYMonthly.map(m => {
      const vahanCount = getVahanForMonth(data.registrationData, m.year, m.month);
      const share = vahanCount > 0 ? +(m.total / vahanCount * 100).toFixed(3) : 0;
      return { ...m, vahanCount, share };
    });

    // Rolling 3-month average across all available months (chrono order)
    const allChronoSorted = sortInFYOrder([...prevFYMonthly, ...currentFYMonthly]);

    // Monthly contribution (% of FYTD)
    const monthContribution = currentFYMonthly.map(m => ({
      ...m,
      contribution: currentFYTD > 0 ? +(m.total / currentFYTD * 100).toFixed(1) : 0,
    }));

    // Quarterly aggregates (FY quarters: Q1=Apr-Jun, Q2=Jul-Sep, Q3=Oct-Dec, Q4=Jan-Mar)
    const quarterMap = (months: MonthlyAggregate[]) => {
      const qMap: Record<number, number> = {};
      months.forEach(m => {
        const q = getFYQuarter(m.month);
        qMap[q] = (qMap[q] || 0) + m.total;
      });
      return qMap;
    };
    const currentFYQuarters = quarterMap(currentFYMonthly);
    const prevFYQuarters = quarterMap(prevFYMonthly);

    // --- Topline KPI Data (independent of FY selector, always shows latest reality) --
    // retailData = current period months, lastYearRetailData = same months last year
    const currentPeriodMonthly = aggregateByMonth(data.retailData);
    const lastYearPeriodMonthly = aggregateByMonth(data.lastYearRetailData);

    // Current month = latest month in retailData
    const currentMonth = currentPeriodMonthly.length > 0 ? currentPeriodMonthly[currentPeriodMonthly.length - 1] : null;

    // Current FY YTD: all months in retailData that belong to the actual current FY
    const actualCurrentFY = getCurrentFY();
    const currentFYFromRetail = filterByFY(data.retailData, actualCurrentFY);
    const currentFYYTDTotal = aggregateByMonth(currentFYFromRetail).reduce((s, m) => s + m.total, 0);

    // Total across the full current-period window returned by the API (all months in retailData)
    const currentPeriodTotal = currentPeriodMonthly.reduce((s, m) => s + m.total, 0);

    // NOTE: The SalesSummary API returns only the last 3 months for both
    // retailData (current year) and lastYearRetailData (same months last year).
    // Labels below reflect the actual months present rather than a full FY.

    // Last FY (same months last year) total — this is a 3-month window, NOT a full FY
    const actualPrevFY: FYPeriod = { label: `FY ${actualCurrentFY.startYear - 1}-${String(actualCurrentFY.startYear).slice(2)}`, startYear: actualCurrentFY.startYear - 1, endYear: actualCurrentFY.startYear };
    const lastYearPeriodAgg = aggregateByMonth(data.lastYearRetailData);
    const lastFYFullTotal = lastYearPeriodAgg.reduce((s, m) => s + m.total, 0);

    // Human-readable month range labels for the 3-month windows
    const currentPeriodLabel = monthRangeLabel(currentPeriodMonthly);
    const lastYearPeriodLabel = monthRangeLabel(lastYearPeriodAgg);

    // Last FY same period (same months as current FY for like-for-like comparison)
    const currentFYMonths = aggregateByMonth(currentFYFromRetail).map(m => m.month);
    const lastYearSamePeriod = aggregateByMonth(data.lastYearRetailData).filter(m => currentFYMonths.includes(m.month));
    const lastFYSamePeriodTotal = lastYearSamePeriod.reduce((s, m) => s + m.total, 0);

    // Current month vs same month last year
    const sameMonthLastYear = currentMonth ? lastYearPeriodMonthly.find(m => m.month === currentMonth.month) : null;
    const currentVsLastYearGrowth = currentMonth && sameMonthLastYear ? getGrowthPct(currentMonth.total, sameMonthLastYear.total) : 0;

    return {
      currentFYMonthly,
      prevFYMonthly,
      currentFYTD,
      prevFYTD,
      fytdGrowth,
      last3Current,
      last3MomGrowth,
      currentPeriodMonthly,
      lastYearPeriodMonthly,
      peakMonth,
      lowestMonth,
      latestMonth,
      momGrowth,
      foyGrowth,
      vahanCurrentFY,
      vahanPrevFY,
      marketShareData,
      allChronoSorted,
      monthContribution,
      currentFYQuarters,
      prevFYQuarters,
      chronoSorted,
      // Topline KPIs
      currentMonth,
      currentFYYTDTotal,
      currentPeriodTotal,
      lastFYFullTotal,
      lastFYSamePeriodTotal,
      sameMonthLastYear,
      currentVsLastYearGrowth,
      actualCurrentFY,
      actualPrevFY,
      currentPeriodLabel,
      lastYearPeriodLabel,
    };
  }, [data, selectedFY, previousFY]);

  // --- Destroy chart utility ------------------------------------------------

  const destroyChart = useCallback((key: string) => {
    if (chartInstances.current[key]) {
      chartInstances.current[key]!.destroy();
      chartInstances.current[key] = null;
    }
  }, []);

  // --- VAHAN TAB CHARTS -----------------------------------------------------

  useEffect(() => {
    if (!derivedData || !data || isLoading || activeSubTab !== "vahan") return;

    // Vahan FY vs Previous FY comparison
    if (vahanFYCompareRef.current) {
      destroyChart("vahanFYCompare");
      const { vahanCurrentFY, vahanPrevFY } = derivedData;

      // Map to FY month labels
      const currentFYVahanByMonth = FY_MONTH_ORDER.map(m => {
        const monthName = MONTH_NAMES[m - 1];
        const match = vahanCurrentFY.find(r => r.month === monthName);
        return match ? parseInt(match.count) : 0;
      });
      const prevFYVahanByMonth = FY_MONTH_ORDER.map(m => {
        const monthName = MONTH_NAMES[m - 1];
        const match = vahanPrevFY.find(r => r.month === monthName);
        return match ? parseInt(match.count) : 0;
      });

      chartInstances.current["vahanFYCompare"] = new Chart(vahanFYCompareRef.current, {
        type: "bar",
        data: {
          labels: FY_MONTH_LABELS,
          datasets: [
            {
              label: `${selectedFY.label} Vahan`,
              data: currentFYVahanByMonth,
              backgroundColor: "rgba(93,173,226,0.5)",
              borderColor: "#5DADE2",
              borderWidth: 1.5,
              borderRadius: 6,
            },
            {
              label: `${previousFY.label} Vahan`,
              data: prevFYVahanByMonth,
              backgroundColor: "rgba(255,210,63,0.4)",
              borderColor: "#FFD23F",
              borderWidth: 1.5,
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: true,
          plugins: { legend: { labels: { color: "#6B8E8C", font: { family: "Space Mono", size: 10 } } } },
          scales: {
            x: { ticks: { color: "#6B8E8C", font: { family: "Space Mono", size: 10 } }, grid: { color: "rgba(43,168,162,0.06)" } },
            y: { ticks: { color: "#6B8E8C", font: { family: "Space Mono", size: 10 }, callback: (v: any) => (v / 1000).toFixed(0) + "K" }, grid: { color: "rgba(43,168,162,0.06)" } },
          },
        } as any,
      });
    }

    // Market Share Chart
    if (marketShareRef.current) {
      destroyChart("marketShare");
      const { marketShareData } = derivedData;
      const validData = marketShareData.filter(m => m.vahanCount > 0);

      if (validData.length > 0) {
        chartInstances.current["marketShare"] = new Chart(marketShareRef.current, {
          type: "bar",
          data: {
            labels: validData.map(m => m.fyLabel),
            datasets: [
              {
                label: "Revolt Sales",
                data: validData.map(m => m.total),
                backgroundColor: "rgba(43,168,162,0.5)",
                borderColor: "#2BA8A2",
                borderWidth: 1.5,
                borderRadius: 4,
                yAxisID: "y",
              },
              {
                label: "Market Share %",
                data: validData.map(m => m.share),
                type: "line" as any,
                borderColor: "#EF6C4A",
                backgroundColor: "rgba(239,108,74,0.1)",
                borderWidth: 3,
                pointRadius: 5,
                pointBackgroundColor: "#EF6C4A",
                tension: 0.3,
                fill: false,
                yAxisID: "y1",
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: true,
            plugins: { legend: { labels: { color: "#6B8E8C", font: { family: "Space Mono", size: 10 } } } },
            scales: {
              x: { ticks: { color: "#6B8E8C", font: { family: "Space Mono", size: 10 } }, grid: { color: "rgba(43,168,162,0.06)" } },
              y: { type: "linear", position: "left", ticks: { color: "#2BA8A2", font: { family: "Space Mono", size: 9 }, callback: (v: any) => fmtN(v) }, grid: { color: "rgba(43,168,162,0.06)" }, title: { display: true, text: "Sales", color: "#2BA8A2", font: { size: 10 } } },
              y1: { type: "linear", position: "right", ticks: { color: "#EF6C4A", font: { family: "Space Mono", size: 9 }, callback: (v: any) => v + "%" }, grid: { display: false }, title: { display: true, text: "Market Share %", color: "#EF6C4A", font: { size: 10 } } },
            },
          } as any,
        });
      }
    }

    return () => {
      destroyChart("vahanFYCompare");
      destroyChart("marketShare");
    };
  }, [derivedData, data, isLoading, activeSubTab, selectedFY, previousFY, destroyChart]);

  // --- FORECAST TAB CHARTS --------------------------------------------------

  useEffect(() => {
    const activeForecast = activeForecastMonth === "current" ? forecast : nextForecast;
    if (!activeForecast || activeSubTab !== "forecast") return;

    // Bear / Base / Bull scenario chart
    // --- Scenario Comparison chart removed ---

    // Model-wise forecast (stacked horizontal bar with bear/base/bull)
    // State-wise forecast (top 10)
    // Color-wise forecast (doughnut)
    // --- Charts removed: data is now presented in tables below ---

    // Forecast vs Actual (recent months from data + both forecast points if both loaded)
    if (forecastVsActualRef.current && data) {
      destroyChart("forecastVsActual");
      const actualMonths = aggregateByMonth(data.retailData).slice(-4);
      const currLabel = forecast ? `${forecast.forecast_period.month.slice(0, 3)} ${String(forecast.forecast_period.year).slice(2)} (F)` : null;
      const nextLabel = nextForecast ? `${nextForecast.forecast_period.month.slice(0, 3)} ${String(nextForecast.forecast_period.year).slice(2)} (F)` : null;

      const labels = [...actualMonths.map(m => m.label)];
      if (currLabel) labels.push(currLabel);
      if (nextLabel) labels.push(nextLabel);

      const actualPad = labels.map((_, i) => i < actualMonths.length ? actualMonths[i].total : null);
      const bearPad = labels.map((_, i) => {
        if (i === actualMonths.length && forecast) return forecast.total_forecasted_sales.bear;
        if (i === actualMonths.length + 1 && nextForecast) return nextForecast.total_forecasted_sales.bear;
        return null;
      });
      const basePad = labels.map((_, i) => {
        if (i === actualMonths.length && forecast) return forecast.total_forecasted_sales.base;
        if (i === actualMonths.length + 1 && nextForecast) return nextForecast.total_forecasted_sales.base;
        return null;
      });
      const bullPad = labels.map((_, i) => {
        if (i === actualMonths.length && forecast) return forecast.total_forecasted_sales.bull;
        if (i === actualMonths.length + 1 && nextForecast) return nextForecast.total_forecasted_sales.bull;
        return null;
      });

      chartInstances.current["forecastVsActual"] = new Chart(forecastVsActualRef.current, {
        type: "line",
        data: {
          labels,
          datasets: [
            {
              label: "Actual Sales",
              data: actualPad,
              borderColor: "#2BA8A2",
              backgroundColor: "rgba(43,168,162,0.1)",
              borderWidth: 3,
              pointBackgroundColor: "#2BA8A2",
              pointRadius: 6,
              tension: 0.3,
              fill: true,
            },
            {
              label: "Bear (F)",
              data: bearPad,
              borderColor: "#EF6C4A",
              backgroundColor: "rgba(239,108,74,0.05)",
              borderWidth: 2,
              borderDash: [4, 3],
              pointBackgroundColor: "#EF6C4A",
              pointRadius: 6,
              tension: 0.3,
              spanGaps: true,
            },
            {
              label: "Base (F)",
              data: basePad,
              borderColor: "#FFD23F",
              backgroundColor: "rgba(255,210,63,0.05)",
              borderWidth: 2,
              borderDash: [4, 3],
              pointBackgroundColor: "#FFD23F",
              pointRadius: 6,
              tension: 0.3,
              spanGaps: true,
            },
            {
              label: "Bull (F)",
              data: bullPad,
              borderColor: "#27AE60",
              backgroundColor: "rgba(39,174,96,0.05)",
              borderWidth: 2,
              borderDash: [4, 3],
              pointBackgroundColor: "#27AE60",
              pointRadius: 6,
              tension: 0.3,
              spanGaps: true,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: true,
          plugins: { legend: { labels: { color: "#6B8E8C", font: { family: "Space Mono", size: 10 } } } },
          scales: {
            x: { ticks: { color: "#6B8E8C", font: { family: "Space Mono", size: 10 } }, grid: { color: "rgba(43,168,162,0.06)" } },
            y: { ticks: { color: "#6B8E8C", font: { family: "Space Mono", size: 10 }, callback: (v: any) => fmtN(v) }, grid: { color: "rgba(43,168,162,0.06)" } },
          },
        } as any,
      });
    }

    return () => {
      destroyChart("forecastVsActual");
    };
  }, [forecast, nextForecast, data, activeSubTab, activeForecastMonth, destroyChart]);

  // --- Loading State ------------------------------------------------------

  if (isLoading) {
    return (
      <div className="panel active">
        <div className="kpi-row">
          {Array(6).fill(0).map((_, i) => <div key={i} className="skeleton skeleton-kpi"></div>)}
        </div>
        <div className="skeleton skeleton-chart" style={{ marginBottom: 20 }}></div>
        <div className="grid-2">
          <div className="skeleton skeleton-chart"></div>
          <div className="skeleton skeleton-chart"></div>
        </div>
      </div>
    );
  }

  // --- Error State --------------------------------------------------------

  if (error || !data || !derivedData) {
    return (
      <div className="panel active">
        <div style={{ background: "var(--card)", borderRadius: 24, padding: "60px 40px", textAlign: "center", boxShadow: "var(--shadow-card)" }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>?</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text)", fontFamily: "Barlow Condensed, sans-serif", marginBottom: 8 }}>
            {error || "No Data Available"}
          </div>
          <div style={{ fontSize: 13, color: "var(--muted)", fontFamily: "Space Mono, monospace" }}>
            Please check the API connection and try again.
          </div>
        </div>
      </div>
    );
  }

  // --- Derived values for render ------------------------------------------

  const { currentFYMonthly, prevFYMonthly, currentFYTD, prevFYTD, fytdGrowth, last3Current, last3MomGrowth, peakMonth, lowestMonth, latestMonth, momGrowth, foyGrowth, marketShareData, vahanCurrentFY } = derivedData;

  // Model-wise breakdown: current (latest) month vs previous month (latest - 1)
  const allRetailCombined = [...data.retailData, ...data.lastYearRetailData];

  // Previous calendar month relative to latest month
  const prevMonthNum = latestMonth ? (latestMonth.month === 1 ? 12 : latestMonth.month - 1) : null;
  const prevMonthYear = latestMonth ? (latestMonth.month === 1 ? latestMonth.year - 1 : latestMonth.year) : null;

  const buildModelMap = (monthNum: number | null, yearNum: number | null): Record<string, number> => {
    const map: Record<string, number> = {};
    if (monthNum == null || yearNum == null) return map;
    allRetailCombined
      .filter(r => r.month === monthNum && r.year === yearNum)
      .forEach(r => { map[r.model] = (map[r.model] || 0) + r.count; });
    return map;
  };

  const currentModelMap = latestMonth ? buildModelMap(latestMonth.month, latestMonth.year) : {};
  const prevModelMap = buildModelMap(prevMonthNum, prevMonthYear);

  // Union of models across both months, sorted by current month sales desc
  const allModelNames = Array.from(new Set([...Object.keys(currentModelMap), ...Object.keys(prevModelMap)]));
  const modelComparison = allModelNames
    .map(model => {
      const current = currentModelMap[model] || 0;
      const previous = prevModelMap[model] || 0;
      return { model, current, previous, change: getGrowthPct(current, previous) };
    })
    .sort((a, b) => b.current - a.current);

  // Labels for the two months being compared
  const prevMonthLabel = prevMonthNum && prevMonthYear ? `${MONTH_SHORT[prevMonthNum - 1]} ${String(prevMonthYear).slice(2)}` : "";
  const sortedModels = modelComparison.map(m => [m.model, m.current] as [string, number]);

  // Vahan gap analysis for current FY
  const gapAnalysis = currentFYMonthly.map(m => {
    const vahanCount = getVahanForMonth(data.registrationData, m.year, m.month);
    return { label: m.label, fyLabel: m.fyLabel, sales: m.total, vahan: vahanCount, gap: vahanCount - m.total, share: vahanCount > 0 ? +(m.total / vahanCount * 100).toFixed(3) : 0 };
  });

  // Vahan FY totals
  const vahanCurrentFYTotal = vahanCurrentFY.reduce((s, r) => s + parseInt(r.count), 0);
  // Full previous FY total (all months available for prev FY)
  const vahanPrevFYFullTotal = derivedData.vahanPrevFY.reduce((s, r) => s + parseInt(r.count), 0);
  // Like-for-like: only previous-FY months that also exist in current FY (e.g. Apr-Jun vs Apr-Jun)
  const currentFYVahanMonths = new Set(vahanCurrentFY.map(r => r.month));
  const vahanPrevFYSamePeriodTotal = derivedData.vahanPrevFY
    .filter(r => currentFYVahanMonths.has(r.month))
    .reduce((s, r) => s + parseInt(r.count), 0);
  // Growth is computed on the same-period basis to avoid partial-vs-full-year distortion
  const vahanFYGrowth = getGrowthPct(vahanCurrentFYTotal, vahanPrevFYSamePeriodTotal);
  // Keep previous-period card total aligned with the growth comparison
  const vahanPrevFYTotal = vahanPrevFYSamePeriodTotal;

  // Average market share
  const validShareData = marketShareData.filter(m => m.share > 0);
  const avgMarketShare = validShareData.length > 0 ? +(validShareData.reduce((s, m) => s + m.share, 0) / validShareData.length).toFixed(3) : 0;

  return (
    <div className="panel active">
      {/* ??????????? HEADER: FY Selector + Sub-Tabs ??????????? */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
        {/* Sub-tab navigation */}
        <div style={{ display: "flex", gap: 4, background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: 4, width: "fit-content" }}>
          {(["forecast", "vahan"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveSubTab(tab)}
              style={{
                background: activeSubTab === tab ? "var(--coral)" : "none",
                border: "none",
                cursor: "pointer",
                padding: "9px 22px",
                borderRadius: 7,
                fontFamily: "Barlow Condensed, sans-serif",
                fontWeight: 600,
                fontSize: 13,
                letterSpacing: 1,
                textTransform: "uppercase",
                color: activeSubTab === tab ? "white" : "var(--muted)",
                transition: "all 0.2s",
                boxShadow: activeSubTab === tab ? "0 0 20px rgba(239,108,74,0.4)" : "none",
              }}
            >
              {tab === "forecast" ? "Forecast Dashboard" : "Vahan Analytics"}
            </button>
          ))}
        </div>

        {/* FY Selector */}
        <FYSelector options={availableFYs} selected={selectedFY} onChange={setSelectedFY} />
      </div>

      {/* ??????????? KPI CARDS ??????????? */}
      <div className="kpi-row">
        <div className="kpi-card" style={{ "--accent-color": "var(--primary)" } as any}>
          <div className="kpi-label">Current Month Sales</div>
          <div className="kpi-value">{derivedData.currentMonth ? fmtN(derivedData.currentMonth.total) : "-"}</div>
          <div className="kpi-sub">{derivedData.currentMonth?.label || ""}</div>
        </div>
        <div className="kpi-card" style={{ "--accent-color": "var(--coral)" } as any}>
          <div className="kpi-label">Current Period Sales</div>
          <div className="kpi-value">{fmtN(derivedData.currentPeriodTotal)}</div>
          <div className="kpi-sub">
            <span className={`kpi-pct ${getGrowthPct(derivedData.currentPeriodTotal, derivedData.lastFYFullTotal) >= 0 ? "good" : "bad"}`}>
              {getGrowthPct(derivedData.currentPeriodTotal, derivedData.lastFYFullTotal) >= 0 ? "+" : "-"} {Math.abs(getGrowthPct(derivedData.currentPeriodTotal, derivedData.lastFYFullTotal))}%
            </span> vs same period LY · {derivedData.currentPeriodLabel}
          </div>
        </div>
        <div className="kpi-card" style={{ "--accent-color": "var(--accent)" } as any}>
          <div className="kpi-label">Past 3 Months (This Year)</div>
          <div className="kpi-value">{fmtN(derivedData.currentPeriodTotal)}</div>
          <div className="kpi-sub" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {derivedData.currentPeriodMonthly.length > 0 ? (
              derivedData.currentPeriodMonthly.map((m) => (
                <span key={`${m.year}-${m.month}`} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span>{m.label}</span>
                  <span style={{ fontWeight: 700, color: "var(--text)" }}>{fmtN(m.total)}</span>
                </span>
              ))
            ) : (
              <span>No data</span>
            )}
          </div>
        </div>
        <div className="kpi-card" style={{ "--accent-color": "var(--coral)" } as any}>
          <div className="kpi-label">Past 3 Months (Last Year)</div>
          <div className="kpi-value">{fmtN(derivedData.lastFYFullTotal)}</div>
          <div className="kpi-sub" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {derivedData.lastYearPeriodMonthly.length > 0 ? (
              derivedData.lastYearPeriodMonthly.map((m) => (
                <span key={`${m.year}-${m.month}`} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span>{m.label}</span>
                  <span style={{ fontWeight: 700, color: "var(--text)" }}>{fmtN(m.total)}</span>
                </span>
              ))
            ) : (
              <span>No data</span>
            )}
          </div>
        </div>
        <div className="kpi-card" style={{ "--accent-color": "var(--sky-blue)" } as any}>
          <div className="kpi-label">{derivedData.currentMonth ? `${derivedData.currentMonth.label} vs ${derivedData.sameMonthLastYear?.label || "LY"}` : "Month Comparison"}</div>
          <div className="kpi-value" style={{ color: derivedData.currentVsLastYearGrowth >= 0 ? "#27AE60" : "#EF6C4A" }}>
            {derivedData.currentVsLastYearGrowth >= 0 ? "+" : ""}{derivedData.currentVsLastYearGrowth}%
          </div>
          <div className="kpi-sub">
            {derivedData.currentMonth ? fmtN(derivedData.currentMonth.total) : "-"} vs {derivedData.sameMonthLastYear ? fmtN(derivedData.sameMonthLastYear.total) : "-"}
          </div>
        </div>
        <div className="kpi-card" style={{ "--accent-color": "var(--success)" } as any}>
          <div className="kpi-label">MoM Growth</div>
          <div className="kpi-value">{momGrowth >= 0 ? "+" : ""}{momGrowth}%</div>
          <div className="kpi-sub">vs Previous Month</div>
        </div>
      </div>

      {/* ???????????????????????????????????????????????????????????????????????
          VAHAN ANALYTICS TAB
      ??????????????????????????????????????????????????????????????????????? */}
      {activeSubTab === "vahan" && (
        <>
          {/* Vahan KPI Summary */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 16, marginBottom: 24 }}>
            <div style={{ background: "var(--card)", borderRadius: 18, padding: "18px 20px", boxShadow: "var(--shadow-card)", border: "1px solid var(--border)" }}>
              <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>EV 2W Market ({selectedFY.label})</div>
              <div style={{ fontSize: 24, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: "#5DADE2" }}>{fmtN(vahanCurrentFYTotal)}</div>
              <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", marginTop: 4 }}>{vahanCurrentFY.length} mo. so far</div>
            </div>
            <div style={{ background: "var(--card)", borderRadius: 18, padding: "18px 20px", boxShadow: "var(--shadow-card)", border: "1px solid var(--border)" }}>
              <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>EV 2W Market ({previousFY.label}) - Same Period</div>
              <div style={{ fontSize: 24, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: "#FFD23F" }}>{fmtN(vahanPrevFYTotal)}</div>
              <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", marginTop: 4 }}>Full FY: {fmtN(vahanPrevFYFullTotal)}</div>
            </div>
            <div style={{ background: "var(--card)", borderRadius: 18, padding: "18px 20px", boxShadow: "var(--shadow-card)", border: "1px solid var(--border)" }}>
              <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>Vahan Market Growth (Same Period)</div>
              <div style={{ fontSize: 24, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: vahanFYGrowth >= 0 ? "#27AE60" : "#EF6C4A" }}>{vahanFYGrowth >= 0 ? "+" : ""}{vahanFYGrowth}%</div>
            </div>
            <div style={{ background: "var(--card)", borderRadius: 18, padding: "18px 20px", boxShadow: "var(--shadow-card)", border: "1px solid var(--border)" }}>
              <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>Revolt Avg Share</div>
              <div style={{ fontSize: 24, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: "#EF6C4A" }}>{avgMarketShare}%</div>
            </div>
          </div>

          {/* Vahan FY Comparison + Market Share */}
          <div className="grid-2">
            {/* Vahan FY Comparison */}
            <div className="chart-card">
              <div className="section-header">
                <div className="section-title">Vahan EV 2W Market - FY Comparison</div>
                <div className="section-tag">MARKET GROWTH</div>
              </div>
              <canvas ref={vahanFYCompareRef}></canvas>
            </div>

            {/* Market Share Chart */}
            <div className="chart-card">
              <div className="section-header">
                <div className="section-title">Revolt Market Share Trend ({selectedFY.label})</div>
                <div className="section-tag">PENETRATION</div>
              </div>
              <canvas ref={marketShareRef}></canvas>
            </div>
          </div>

          {/* Gap Analysis Table */}
          <div className="table-card" style={{ marginTop: 20 }}>
            <div className="table-header">
              <div className="section-title" style={{ fontSize: 14 }}>Sales vs Vahan Gap Analysis ({selectedFY.label})</div>
              <div className="section-tag">MARKET OPPORTUNITY</div>
            </div>
            <div className="scrollable">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th className="num">Revolt Sales</th>
                    <th className="num">Vahan (EV 2W Total)</th>
                    <th className="num">Gap (Opportunity)</th>
                    <th className="num">Market Share</th>
                  </tr>
                </thead>
                <tbody>
                  {gapAnalysis.map((row) => (
                    <tr key={row.label}>
                      <td style={{ fontWeight: 600 }}>{row.label}</td>
                      <td className="num" style={{ color: "#2BA8A2", fontWeight: 700 }}>{fmtN(row.sales)}</td>
                      <td className="num">{row.vahan > 0 ? fmtN(row.vahan) : "-"}</td>
                      <td className="num" style={{ color: "var(--muted)" }}>{row.vahan > 0 ? fmtN(row.gap) : "-"}</td>
                      <td className="num" style={{ fontWeight: 700, color: "#EF6C4A" }}>{row.share > 0 ? `${row.share}%` : "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ???????????????????????????????????????????????????????????????????????
          FORECAST TAB
      ??????????????????????????????????????????????????????????????????????? */}
      {activeSubTab === "forecast" && (
        <>
          {forecastLoading && (
            <>
              <div className="skeleton skeleton-chart" style={{ marginBottom: 20, height: 200 }}></div>
              <div className="grid-2">
                <div className="skeleton skeleton-chart"></div>
                <div className="skeleton skeleton-chart"></div>
              </div>
            </>
          )}

          {forecastError && !forecastLoading && (
            <div style={{ background: "var(--card)", borderRadius: 24, padding: "60px 40px", textAlign: "center", boxShadow: "var(--shadow-card)" }}>
              <div style={{ fontSize: 48, marginBottom: 16 }}>?</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text)", fontFamily: "Barlow Condensed, sans-serif", marginBottom: 8 }}>{forecastError}</div>
              <button
                onClick={refreshForecast}
                style={{ marginTop: 16, background: "var(--coral)", color: "white", border: "none", padding: "10px 24px", borderRadius: 8, cursor: "pointer", fontFamily: "Barlow Condensed, sans-serif", fontWeight: 700, fontSize: 13, letterSpacing: 1, textTransform: "uppercase" }}
              >
                Retry
              </button>
            </div>
          )}

          {forecast && !forecastLoading && (() => {
            const activeForecast = activeForecastMonth === "current" ? forecast : nextForecast;
            if (!activeForecast) return null;
            return (
            <>
              {/* Month Switcher */}
              <div style={{ display: "flex", gap: 4, marginBottom: 16, background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10, padding: 4, width: "fit-content" }}>
                <button
                  onClick={() => setActiveForecastMonth("current")}
                  style={{
                    background: activeForecastMonth === "current" ? "var(--primary)" : "none",
                    border: "none",
                    cursor: "pointer",
                    padding: "8px 18px",
                    borderRadius: 7,
                    fontFamily: "Barlow Condensed, sans-serif",
                    fontWeight: 600,
                    fontSize: 12,
                    letterSpacing: 1,
                    textTransform: "uppercase",
                    color: activeForecastMonth === "current" ? "white" : "var(--muted)",
                    transition: "all 0.2s",
                  }}
                >
                  {forecast.forecast_period.month} {forecast.forecast_period.year}
                </button>
                <button
                  onClick={() => setActiveForecastMonth("next")}
                  disabled={!nextForecast}
                  style={{
                    background: activeForecastMonth === "next" ? "var(--primary)" : "none",
                    border: "none",
                    cursor: nextForecast ? "pointer" : "not-allowed",
                    padding: "8px 18px",
                    borderRadius: 7,
                    fontFamily: "Barlow Condensed, sans-serif",
                    fontWeight: 600,
                    fontSize: 12,
                    letterSpacing: 1,
                    textTransform: "uppercase",
                    color: activeForecastMonth === "next" ? "white" : "var(--muted)",
                    opacity: nextForecast ? 1 : 0.5,
                    transition: "all 0.2s",
                  }}
                >
                  {nextForecast ? `${nextForecast.forecast_period.month} ${nextForecast.forecast_period.year}` : "Next Month"}
                </button>
              </div>

              {/* Quick comparison summary (when both forecasts loaded) */}
              {forecast && nextForecast && (
                <div style={{ background: "var(--card)", borderRadius: 18, padding: "16px 22px", marginBottom: 20, boxShadow: "var(--shadow-card)", border: "1px solid var(--border)" }}>
                  <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1.5, marginBottom: 10 }}>Two-Month Outlook</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                    <div style={{ background: "var(--surface)", borderRadius: 10, padding: "12px 14px", border: "1px solid var(--border)" }}>
                      <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1 }}>{forecast.forecast_period.month} (Base)</div>
                      <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: "#2BA8A2" }}>{fmtN(forecast.total_forecasted_sales.base)}</div>
                    </div>
                    <div style={{ background: "var(--surface)", borderRadius: 10, padding: "12px 14px", border: "1px solid var(--border)" }}>
                      <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1 }}>{nextForecast.forecast_period.month} (Base)</div>
                      <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: "#5DADE2" }}>{fmtN(nextForecast.total_forecasted_sales.base)}</div>
                    </div>
                    <div style={{ background: "var(--surface)", borderRadius: 10, padding: "12px 14px", border: "1px solid var(--border)" }}>
                      <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1 }}>Two-Month Total (Base)</div>
                      <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: "#EF6C4A" }}>{fmtN(forecast.total_forecasted_sales.base + nextForecast.total_forecasted_sales.base)}</div>
                    </div>
                  </div>
                </div>
              )}

              {/* Hero Forecast Banner */}
              <div style={{ background: "linear-gradient(135deg, var(--card), var(--card2))", borderRadius: 24, padding: "28px 32px", marginBottom: 20, boxShadow: "var(--shadow-card)", border: "1px solid var(--border)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1.5 }}>Demand Forecast for</div>
                    <div style={{ fontSize: 32, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: "var(--text)", letterSpacing: 1 }}>{activeForecast.forecast_period.month} {activeForecast.forecast_period.year}</div>
                  </div>
                  <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
                    <div style={{ textAlign: "right" }} title={activeForecast.confidence_score?.explanation || ""}>
                      <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1 }}>Confidence</div>
                      <div style={{ fontSize: 28, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: activeForecast.confidence_score.value >= 80 ? "#27AE60" : activeForecast.confidence_score.value >= 60 ? "#FFD23F" : "#EF6C4A" }}>{activeForecast.confidence_score.value}%</div>
                    </div>
                    <button
                      onClick={refreshForecast}
                      disabled={forecastLoading}
                      style={{ background: "var(--coral)", color: "white", border: "none", padding: "10px 18px", borderRadius: 8, cursor: forecastLoading ? "wait" : "pointer", fontFamily: "Barlow Condensed, sans-serif", fontWeight: 700, fontSize: 12, letterSpacing: 1, textTransform: "uppercase", boxShadow: "0 0 12px rgba(239,108,74,0.3)" }}
                    >
                      Regenerate
                    </button>
                  </div>
                </div>

                {/* Bear/Base/Bull Cards */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
                  <div style={{ background: "var(--surface)", borderRadius: 14, padding: "18px 22px", border: "1px solid var(--border)", borderLeft: "5px solid #EF6C4A", textAlign: "center" }}>
                    <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>Bear Case</div>
                    <div style={{ fontSize: 32, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: "#EF6C4A" }}>{fmtN(activeForecast.total_forecasted_sales.bear)}</div>
                    <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", marginTop: 4 }}>Conservative estimate</div>
                  </div>
                  <div style={{ background: "var(--surface)", borderRadius: 14, padding: "18px 22px", border: "2px solid #2BA8A2", borderLeft: "5px solid #2BA8A2", textAlign: "center", boxShadow: "0 0 16px rgba(43,168,162,0.15)" }}>
                    <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>Base Case (Most Likely)</div>
                    <div style={{ fontSize: 36, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: "#2BA8A2" }}>{fmtN(activeForecast.total_forecasted_sales.base)}</div>
                    <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", marginTop: 4 }}>Expected demand</div>
                  </div>
                  <div style={{ background: "var(--surface)", borderRadius: 14, padding: "18px 22px", border: "1px solid var(--border)", borderLeft: "5px solid #27AE60", textAlign: "center" }}>
                    <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>Bull Case</div>
                    <div style={{ fontSize: 32, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: "#27AE60" }}>{fmtN(activeForecast.total_forecasted_sales.bull)}</div>
                    <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", marginTop: 4 }}>Optimistic estimate</div>
                  </div>
                </div>

                {/* Growth metrics row */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12, marginTop: 20 }}>
                  <div style={{ background: "var(--card)", borderRadius: 10, padding: "12px 16px", border: "1px solid var(--border)" }}>
                    <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1 }}>YoY Growth (Industry)</div>
                    <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: activeForecast.yoy_growth_percentage.value >= 0 ? "#27AE60" : "#EF6C4A" }}>
                      {activeForecast.yoy_growth_percentage.value >= 0 ? "+" : ""}{activeForecast.yoy_growth_percentage.value}%
                    </div>
                    {activeForecast.yoy_growth_percentage?.explanation && (
                      <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", lineHeight: 1.5, marginTop: 6 }}>{activeForecast.yoy_growth_percentage.explanation}</div>
                    )}
                  </div>
                  <div style={{ background: "var(--card)", borderRadius: 10, padding: "12px 16px", border: "1px solid var(--border)" }}>
                    <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1 }}>MoM Growth (Industry)</div>
                    <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: activeForecast.mom_growth_percentage.value >= 0 ? "#27AE60" : "#EF6C4A" }}>
                      {activeForecast.mom_growth_percentage.value >= 0 ? "+" : ""}{activeForecast.mom_growth_percentage.value}%
                    </div>
                    {activeForecast.mom_growth_percentage?.explanation && (
                      <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", lineHeight: 1.5, marginTop: 6 }}>{activeForecast.mom_growth_percentage.explanation}</div>
                    )}
                  </div>
                  {activeForecast.yoy_growth_revolt_sales && (
                    <div style={{ background: "var(--card)", borderRadius: 10, padding: "12px 16px", border: "1px solid var(--border)" }}>
                      <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1 }}>YoY Growth (Revolt)</div>
                      <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: activeForecast.yoy_growth_revolt_sales.value >= 0 ? "#27AE60" : "#EF6C4A" }}>
                        {activeForecast.yoy_growth_revolt_sales.value >= 0 ? "+" : ""}{activeForecast.yoy_growth_revolt_sales.value}%
                      </div>
                      {activeForecast.yoy_growth_revolt_sales.explanation && (
                        <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", lineHeight: 1.5, marginTop: 6 }}>{activeForecast.yoy_growth_revolt_sales.explanation}</div>
                      )}
                    </div>
                  )}
                  {activeForecast.mom_growth_percentage_revolt_sales && (
                    <div style={{ background: "var(--card)", borderRadius: 10, padding: "12px 16px", border: "1px solid var(--border)" }}>
                      <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1 }}>MoM Growth (Revolt)</div>
                      <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: activeForecast.mom_growth_percentage_revolt_sales.value >= 0 ? "#27AE60" : "#EF6C4A" }}>
                        {activeForecast.mom_growth_percentage_revolt_sales.value >= 0 ? "+" : ""}{activeForecast.mom_growth_percentage_revolt_sales.value}%
                      </div>
                      {activeForecast.mom_growth_percentage_revolt_sales.explanation && (
                        <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", lineHeight: 1.5, marginTop: 6 }}>{activeForecast.mom_growth_percentage_revolt_sales.explanation}</div>
                      )}
                    </div>
                  )}
                  <div style={{ background: "var(--card)", borderRadius: 10, padding: "12px 16px", border: "1px solid var(--border)" }}>
                    <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1 }}>Festival Impact</div>
                    <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: "#5DADE2" }}>{activeForecast.festival_impact_multiplier.value}x</div>
                    {activeForecast.festival_impact_multiplier?.explanation && (
                      <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", lineHeight: 1.5, marginTop: 6 }}>{activeForecast.festival_impact_multiplier.explanation}</div>
                    )}
                  </div>
                  {activeForecast.last_year_sales && (
                    <div style={{ background: "var(--card)", borderRadius: 10, padding: "12px 16px", border: "1px solid var(--border)" }}>
                      <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1 }}>Last Year Sales</div>
                      <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "Barlow Condensed, sans-serif", color: "#5DADE2" }}>{fmtN(activeForecast.last_year_sales.value)}</div>
                      {activeForecast.last_year_sales.explanation && (
                        <div style={{ fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", lineHeight: 1.5, marginTop: 6 }}>{activeForecast.last_year_sales.explanation}</div>
                      )}
                    </div>
                  )}
                </div>

                {/* Total forecast explanation */}
                {activeForecast.total_forecasted_sales.explanation && (
                  <div style={{ marginTop: 16, background: "var(--surface)", borderRadius: 10, padding: "12px 16px", border: "1px solid var(--border)", borderLeft: "4px solid #2BA8A2" }}>
                    <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>How this forecast was derived</div>
                    <div style={{ fontSize: 12, color: "var(--text)", fontFamily: "Barlow, sans-serif", lineHeight: 1.6 }}>{activeForecast.total_forecasted_sales.explanation}</div>
                  </div>
                )}
                {activeForecast.confidence_score?.explanation && (
                  <div style={{ marginTop: 12, background: "var(--surface)", borderRadius: 10, padding: "12px 16px", border: "1px solid var(--border)", borderLeft: "4px solid #FFD23F" }}>
                    <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 }}>Confidence rationale</div>
                    <div style={{ fontSize: 12, color: "var(--text)", fontFamily: "Barlow, sans-serif", lineHeight: 1.6 }}>{activeForecast.confidence_score.explanation}</div>
                  </div>
                )}
              </div>

              {/* Forecast vs Recent Actual Sales */}
              <div className="chart-card" style={{ marginBottom: 20 }}>
                <div className="section-header">
                  <div className="section-title">Recent Actuals = Forecast Trajectory</div>
                  <div className="section-tag">TREND</div>
                </div>
                <canvas ref={forecastVsActualRef}></canvas>
              </div>

              {/* Model-wise Forecast (summary table) */}
              {activeForecast.model_wise_forecast && activeForecast.model_wise_forecast.length > 0 && (
                <div className="table-card" style={{ marginTop: 20 }}>
                  <div className="table-header">
                    <div className="section-title" style={{ fontSize: 14 }}>Model-wise Forecast</div>
                    <div className="section-tag">PRODUCT BREAKDOWN</div>
                  </div>
                  <table className="data-table" style={{ tableLayout: "fixed", width: "100%" }}>
                    <colgroup>
                      <col style={{ width: "34%" }} />
                      <col style={{ width: "14%" }} />
                      <col style={{ width: "12%" }} />
                      <col style={{ width: "12%" }} />
                      <col style={{ width: "12%" }} />
                      <col style={{ width: "16%" }} />
                    </colgroup>
                    <thead>
                      <tr>
                        <th>Model</th>
                        <th className="num">LY Sales ({activeForecast.forecast_period.month.slice(0, 3)} {activeForecast.forecast_period.year - 1})</th>
                        <th className="num">Bear</th>
                        <th className="num">Base</th>
                        <th className="num">Bull</th>
                        <th>Share % / Trend</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeForecast.model_wise_forecast.map(m => (
                        <tr key={m.model} title={m.explanation || ""}>
                          <td style={{ fontWeight: 600 }}>
                            {m.model}
                            {m.explanation && (
                              <div style={{ fontWeight: 400, fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", lineHeight: 1.5, marginTop: 4, whiteSpace: "normal", maxWidth: 480 }}>{m.explanation}</div>
                            )}
                          </td>
                          <td className="num" style={{ color: "var(--muted)" }}>{m.last_year_sales != null ? fmtN(m.last_year_sales) : "-"}</td>
                          <td className="num" style={{ color: "#EF6C4A" }}>{fmtN(m.forecasted_sales.bear)}</td>
                          <td className="num" style={{ fontWeight: 700, color: "#2BA8A2" }}>{fmtN(m.forecasted_sales.base)}</td>
                          <td className="num" style={{ color: "#27AE60" }}>{fmtN(m.forecasted_sales.bull)}</td>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <span style={{ fontSize: 11, fontFamily: "Space Mono, monospace", color: "var(--muted)" }}>{m.market_share_percentage}%</span>
                              <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 4, fontFamily: "Space Mono, monospace", fontWeight: 700, background: m.growth_trend === "Growing" ? "rgba(39,174,96,0.12)" : m.growth_trend === "Declining" ? "rgba(239,108,74,0.12)" : "rgba(255,210,63,0.12)", color: m.growth_trend === "Growing" ? "#27AE60" : m.growth_trend === "Declining" ? "#EF6C4A" : "#E6B800" }}>{m.growth_trend}</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Model & Color Forecast (one block per bike, fully visible) */}
              {activeForecast.model_color_combinations && activeForecast.model_color_combinations.length > 0 && (
                <div style={{ marginTop: 20 }}>
                  <div className="section-header" style={{ marginBottom: 14 }}>
                    <div className="section-title">Model &amp; Color Forecast</div>
                    <div className="section-tag">PER BIKE - BEAR - BASE - BULL</div>
                  </div>

                  {(() => {
                    const groups = activeForecast.model_color_combinations.reduce((acc, c) => {
                      (acc[c.model] = acc[c.model] || []).push(c);
                      return acc;
                    }, {} as Record<string, ModelColorCombo[]>);

                    return Object.entries(groups).map(([model, combos]) => {
                      const info = activeForecast.model_wise_forecast.find(m => m.model === model);
                      const totalBear = combos.reduce((s, c) => s + (c.forecasted_sales?.bear || 0), 0);
                      const totalBase = combos.reduce((s, c) => s + (c.forecasted_sales?.base || 0), 0);
                      const totalBull = combos.reduce((s, c) => s + (c.forecasted_sales?.bull || 0), 0);
                      const trend = info?.growth_trend;
                      const trendBg = trend === "Growing" ? "rgba(39,174,96,0.12)" : trend === "Declining" ? "rgba(239,108,74,0.12)" : "rgba(255,210,63,0.12)";
                      const trendColor = trend === "Growing" ? "#27AE60" : trend === "Declining" ? "#EF6C4A" : "#E6B800";

                      return (
                        <div className="table-card" style={{ marginBottom: 18 }} key={model}>
                          <div className="table-header" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                            <div className="section-title" style={{ fontSize: 16 }}>{model}</div>
                            {trend && (
                              <span style={{ fontSize: 10, padding: "3px 10px", borderRadius: 4, fontFamily: "Space Mono, monospace", fontWeight: 700, background: trendBg, color: trendColor }}>{trend}</span>
                            )}
                            {info?.market_share_percentage != null && (
                              <span style={{ fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace" }}>{info.market_share_percentage}% market share</span>
                            )}
                            <span style={{ marginLeft: "auto", fontSize: 11, fontFamily: "Space Mono, monospace", color: "var(--muted)" }}>
                              Total Base: <strong style={{ color: "#2BA8A2" }}>{fmtN(totalBase)}</strong>
                            </span>
                          </div>

                          <table className="data-table" style={{ tableLayout: "fixed", width: "100%" }}>
                            <colgroup>
                              <col style={{ width: "40%" }} />
                              <col style={{ width: "12%" }} />
                              <col style={{ width: "12%" }} />
                              <col style={{ width: "12%" }} />
                              <col style={{ width: "12%" }} />
                              <col style={{ width: "12%" }} />
                            </colgroup>
                            <thead>
                              <tr>
                                <th>Color</th>
                                <th className="num">LY Sales ({activeForecast.forecast_period.month.slice(0, 3)} {activeForecast.forecast_period.year - 1})</th>
                                <th className="num">Bear</th>
                                <th className="num">Base</th>
                                <th className="num">Bull</th>
                                <th className="num">% of Model</th>
                              </tr>
                            </thead>
                            <tbody>
                              {combos.map((c, i) => (
                                <tr key={`${model}-${c.color}-${i}`} title={c.explanation || ""}>
                                  <td style={{ fontWeight: 600 }}>
                                    {c.color}
                                    {c.explanation && (
                                      <div style={{ fontWeight: 400, fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", lineHeight: 1.5, marginTop: 4, whiteSpace: "normal", maxWidth: 480 }}>{c.explanation}</div>
                                    )}
                                  </td>
                                  <td className="num" style={{ color: "var(--muted)" }}>{c.last_year_sales != null ? fmtN(c.last_year_sales) : "-"}</td>
                                  <td className="num" style={{ color: "#EF6C4A" }}>{fmtN(c.forecasted_sales.bear)}</td>
                                  <td className="num" style={{ fontWeight: 700, color: "#2BA8A2" }}>{fmtN(c.forecasted_sales.base)}</td>
                                  <td className="num" style={{ color: "#27AE60" }}>{fmtN(c.forecasted_sales.bull)}</td>
                                  <td className="num">{c.percentage_of_model_total}%</td>
                                </tr>
                              ))}
                              <tr style={{ borderTop: "2px solid var(--border)", background: "var(--surface)" }}>
                                <td style={{ fontWeight: 700 }}>Total ({model})</td>
                                <td className="num"></td>
                                <td className="num" style={{ fontWeight: 700, color: "#EF6C4A" }}>{fmtN(totalBear)}</td>
                                <td className="num" style={{ fontWeight: 700, color: "#2BA8A2" }}>{fmtN(totalBase)}</td>
                                <td className="num" style={{ fontWeight: 700, color: "#27AE60" }}>{fmtN(totalBull)}</td>
                                <td className="num" style={{ fontWeight: 700 }}>100%</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}

              {/* State-wise Forecast Table */}
              <div className="table-card" style={{ marginTop: 20 }}>
                <div className="table-header">
                  <div className="section-title" style={{ fontSize: 14 }}>State-wise Forecast Detail</div>
                  <div className="section-tag">{activeForecast.state_wise_forecast.length} STATES</div>
                </div>
                <div className="scrollable">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>State</th>
                        <th className="num">LY Sales</th>
                        <th className="num">Bear</th>
                        <th className="num">Base</th>
                        <th className="num">Bull</th>
                        <th>Trend</th>
                        <th>Confidence</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeForecast.state_wise_forecast.map((s, idx) => (
                        <tr key={s.state} title={s.explanation || ""}>
                          <td><span className={`rank ${idx === 0 ? "rank-1" : idx === 1 ? "rank-2" : idx === 2 ? "rank-3" : "rank-n"}`}>{idx + 1}</span></td>
                          <td style={{ fontWeight: 600 }}>
                            {s.state}
                            {s.explanation && (
                              <div style={{ fontWeight: 400, fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", lineHeight: 1.5, marginTop: 4, whiteSpace: "normal", maxWidth: 360 }}>{s.explanation}</div>
                            )}
                          </td>
                          <td className="num" style={{ color: "var(--muted)" }}>{s.last_year_sales != null ? fmtN(s.last_year_sales) : "-"}</td>
                          <td className="num" style={{ color: "#EF6C4A" }}>{fmtN(s.forecasted_sales.bear)}</td>
                          <td className="num" style={{ fontWeight: 700, color: "#2BA8A2" }}>{fmtN(s.forecasted_sales.base)}</td>
                          <td className="num" style={{ color: "#27AE60" }}>{fmtN(s.forecasted_sales.bull)}</td>
                          <td>
                            <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 4, fontFamily: "Space Mono, monospace", fontWeight: 700, background: s.growth_trend === "Growing" ? "rgba(39,174,96,0.12)" : s.growth_trend === "Declining" ? "rgba(239,108,74,0.12)" : "rgba(255,210,63,0.12)", color: s.growth_trend === "Growing" ? "#27AE60" : s.growth_trend === "Declining" ? "#EF6C4A" : "#E6B800" }}>
                              {s.growth_trend === "Growing" ? "+ " : s.growth_trend === "Declining" ? "- " : "= "}{s.growth_trend}
                            </span>
                          </td>
                          <td>
                            <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 4, fontFamily: "Space Mono, monospace", fontWeight: 700, background: s.confidence_level === "High" ? "rgba(39,174,96,0.12)" : s.confidence_level === "Medium" ? "rgba(255,210,63,0.12)" : "rgba(239,108,74,0.12)", color: s.confidence_level === "High" ? "#27AE60" : s.confidence_level === "Medium" ? "#E6B800" : "#EF6C4A" }}>
                              {s.confidence_level}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Model-wise Forecast Table */}
              <div className="table-card" style={{ marginTop: 20 }}>
                <div className="table-header">
                  <div className="section-title" style={{ fontSize: 14 }}>Model-wise Forecast</div>
                  <div className="section-tag">PRODUCT BREAKDOWN</div>
                </div>
                <div className="scrollable">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Model</th>
                        <th className="num">LY Sales</th>
                        <th className="num">Bear</th>
                        <th className="num">Base</th>
                        <th className="num">Bull</th>
                        <th className="num">Share %</th>
                        <th>Trend</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeForecast.model_wise_forecast.map(m => (
                        <tr key={m.model} title={m.explanation || ""}>
                          <td style={{ fontWeight: 600 }}>
                            {m.model}
                            {m.explanation && (
                              <div style={{ fontWeight: 400, fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", lineHeight: 1.5, marginTop: 4, whiteSpace: "normal", maxWidth: 360 }}>{m.explanation}</div>
                            )}
                          </td>
                          <td className="num" style={{ color: "var(--muted)" }}>{m.last_year_sales != null ? fmtN(m.last_year_sales) : "-"}</td>
                          <td className="num" style={{ color: "#EF6C4A" }}>{fmtN(m.forecasted_sales.bear)}</td>
                          <td className="num" style={{ fontWeight: 700, color: "#2BA8A2" }}>{fmtN(m.forecasted_sales.base)}</td>
                          <td className="num" style={{ color: "#27AE60" }}>{fmtN(m.forecasted_sales.bull)}</td>
                          <td className="num">{m.market_share_percentage}%</td>
                          <td>
                            <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 4, fontFamily: "Space Mono, monospace", fontWeight: 700, background: m.growth_trend === "Growing" ? "rgba(39,174,96,0.12)" : m.growth_trend === "Declining" ? "rgba(239,108,74,0.12)" : "rgba(255,210,63,0.12)", color: m.growth_trend === "Growing" ? "#27AE60" : m.growth_trend === "Declining" ? "#EF6C4A" : "#E6B800" }}>{m.growth_trend}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Festivals + Assumptions + Risks */}
              <div className="grid-2" style={{ marginTop: 20 }}>
                {/* Upcoming Festivals */}
                {activeForecast.upcoming_festivals.length > 0 && (
                  <div className="chart-card">
                    <div className="section-header">
                      <div className="section-title">Upcoming Festivals</div>
                      <div className="section-tag">SEASONAL DRIVERS</div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      {activeForecast.upcoming_festivals.map((f, i) => (
                        <div key={i} style={{ background: "var(--surface)", borderRadius: 12, padding: "14px 18px", border: "1px solid var(--border)", borderLeft: `4px solid ${f.expected_impact === "High" ? "#27AE60" : f.expected_impact === "Medium" ? "#FFD23F" : "#5DADE2"}` }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                            <span style={{ fontWeight: 700, fontSize: 14, color: "var(--text)", fontFamily: "Barlow Condensed, sans-serif", letterSpacing: 0.5 }}>{f.name}</span>
                            <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 4, fontFamily: "Space Mono, monospace", fontWeight: 700, background: f.expected_impact === "High" ? "rgba(39,174,96,0.12)" : f.expected_impact === "Medium" ? "rgba(255,210,63,0.12)" : "rgba(93,173,226,0.12)", color: f.expected_impact === "High" ? "#27AE60" : f.expected_impact === "Medium" ? "#E6B800" : "#5DADE2" }}>
                              {f.expected_impact} Impact
                            </span>
                          </div>
                          <div style={{ fontSize: 11, color: "var(--muted)", fontFamily: "Space Mono, monospace" }}>
                            Affected Regions: {f.affected_regions.join(", ")}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Model + Method */}
                <div className="chart-card">
                  <div className="section-header">
                    <div className="section-title">Forecasting Method</div>
                    <div className="section-tag">MODEL</div>
                  </div>
                  <div style={{ background: "var(--surface)", borderRadius: 12, padding: "14px 18px", border: "1px solid var(--border)" }}>
                    <div style={{ fontSize: 9, color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>Prediction Model</div>
                    <div style={{ fontSize: 12, color: "var(--text)", fontFamily: "Barlow, sans-serif", lineHeight: 1.6 }}>{activeForecast.prediction_model}</div>
                  </div>
                </div>
              </div>

              {/* Assumptions + Risks */}
              <div className="grid-2" style={{ marginTop: 20 }}>
                {/* Key Assumptions */}
                <div className="chart-card">
                  <div className="section-header">
                    <div className="section-title">Key Assumptions</div>
                    <div className="section-tag">PREMISES</div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {activeForecast.key_assumptions.map((a, i) => (
                      <div key={i} style={{ background: "var(--surface)", borderRadius: 10, padding: "12px 16px", border: "1px solid var(--border)", borderLeft: "4px solid #2BA8A2", display: "flex", alignItems: "flex-start", gap: 10 }}>
                        <span style={{ color: "#27AE60", fontWeight: 700, fontSize: 14 }}></span>
                        <span style={{ fontSize: 12, color: "var(--text)", fontFamily: "Barlow, sans-serif", lineHeight: 1.6 }}>{a}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Risk Factors */}
                <div className="chart-card">
                  <div className="section-header">
                    <div className="section-title">? Risk Factors</div>
                    <div className="section-tag">CAUTION</div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {activeForecast.risk_factors.map((r, i) => (
                      <div key={i} style={{ background: "var(--surface)", borderRadius: 10, padding: "12px 16px", border: "1px solid var(--border)", borderLeft: "4px solid #EF6C4A", display: "flex", alignItems: "flex-start", gap: 10 }}>
                        <span style={{ color: "#EF6C4A", fontWeight: 700, fontSize: 14 }}>!</span>
                        <span style={{ fontSize: 12, color: "var(--text)", fontFamily: "Barlow, sans-serif", lineHeight: 1.6 }}>{r}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Model & Color Forecast moved above (after Forecast Trajectory) */}

            </>
            );
          })()}
        </>
      )}
    </div>
  );
}
