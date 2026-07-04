"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import Chart from "chart.js/auto";
import apiClient from "@/lib/apiClient";
import { fmtN } from "./shared";

/* ---------------------------------------------------------------------------
 * Spare Parts Forecasting
 *
 * Data source: GET /api/leads/forecasts/sparePartForecast?date=YYYY-MM-DD
 * Response (data):
 *   forecastData.forecast_data.forecast_period      : { year, month }
 *   forecastData.forecast_data.production_forecasts[]: { name, value, thought_process }
 *                                                      (per bike-model production plan + AI reasoning)
 *   forecastData.created_at                          : generation timestamp
 *   availableStock[] : { ItemCode, Description, "Item Group",
 *                        "Warehouse Code", "Warehouse Name",
 *                        "Warehouse Qty", "Committed Qty",
 *                        "On Order Qty", "Available Qty" }          (per warehouse)
 *   predictedSpareData[] : { component_code, component_description,
 *                            fg_description, component_qty, predicted_demand }
 *                          (BOM-exploded demand per component, per bike model/assembly)
 *
 * Relationships used:
 *   Bike Model -> Production Forecast (production_forecasts, with reasoning)
 *   Spare Part -> Forecast Demand     (predictedSpareData, aggregated across models)
 *   Spare Part -> Current Inventory   (availableStock, aggregated across warehouses)
 *   Bike Model -> BOM -> Parts        (predictedSpareData, fg_description = bike/assembly)
 * ------------------------------------------------------------------------- */

// --- Raw API shapes ----------------------------------------------------------

interface ProductionForecast { name: string; value: number; thought_process?: string; }
interface SpareRecord {
  component_code: string;
  component_description: string;
  fg_description: string;
  component_qty: number;
  predicted_demand: number;
}
interface StockRecord {
  ItemCode: string;
  Description: string;
  "Item Group": string;
  "Warehouse Code": string;
  "Warehouse Name": string;
  "Warehouse Qty": number;
  "Committed Qty": number;
  "On Order Qty": number;
  "Available Qty": number;
}

interface ApiPayload {
  forecastData: {
    forecast_data: string | {
      production_forecasts?: ProductionForecast[];
      forecast_period?: { year: number; month: string };
    };
    created_at: string;
  } | null;
  availableStock: StockRecord[];
  predictedSpareData?: SpareRecord[];
}

// --- Normalised models -------------------------------------------------------

type StockStatus = "Available" | "Low Stock" | "Out of Stock" | "Excess";
type Priority = "Critical" | "High" | "Medium";

// Per-model usage of a single spare part (demand + BOM qty contributed by that model)
interface ModelUsage {
  name: string;
  demand: number;  // predicted_demand this part gets from this model/assembly
  qty: number;     // BOM component_qty for this part in this model/assembly
}

interface PartRow {
  itemCode: string;
  itemName: string;
  forecast: number;
  currentStock: number;   // aggregated Warehouse Qty
  committed: number;
  onOrder: number;
  warehouseQty: number;
  shortage: number;       // max(0, forecast - currentStock)
  recommendedBuy: number; // max(0, forecast - currentStock - onOrder)
  status: StockStatus;
  priority: Priority | null;
  models: ModelUsage[];   // models/assemblies that consume this part, with demand
  modelsLabel: string;
}

// --- Tunable thresholds ------------------------------------------------------
const EXCESS_MULTIPLE = 3; // stock >= forecast * this  => flagged as excess inventory

// --- Status visuals ----------------------------------------------------------
const STATUS_COLOR: Record<StockStatus, string> = {
  Available: "var(--green)",
  "Low Stock": "var(--amber)",
  "Out of Stock": "var(--red)",
  Excess: "var(--sky-blue)",
};
const PRIORITY_COLOR: Record<Priority, string> = {
  Critical: "var(--red)",
  High: "#FF8A3D",
  Medium: "var(--amber)",
};

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * Semi-finished assembly placeholders are emitted in the BOM with a component
 * code ending in "_SFG" (e.g. "RM3AW1RRCK0CWERB_SFG"). These are intermediate
 * assemblies manufactured in-house, not procurable spare parts, and they carry
 * no stock record. Their constituent raw materials are already represented
 * under the matching "Semi Finished …" fg_description rows, so they must be
 * excluded from procurement analysis to avoid phantom shortages.
 */
function isSemiFinished(code: unknown): boolean {
  return /_SFG$/i.test(String(code ?? "").trim());
}

function classifyStatus(forecast: number, stock: number): StockStatus {
  if (stock <= 0) return "Out of Stock";
  if (forecast > 0 && stock < forecast) return "Low Stock";
  if (forecast > 0 && stock >= forecast * EXCESS_MULTIPLE) return "Excess";
  return "Available";
}

function classifyPriority(forecast: number, stock: number): Priority | null {
  const shortage = forecast - stock;
  if (shortage <= 0) return null;
  if (stock <= 0) return "Critical";
  const coverage = stock / forecast;
  if (coverage < 0.5) return "High";
  return "Medium";
}

// --- Visual helper components ------------------------------------------------

function StatusBadge({ status }: { status: StockStatus }) {
  const color = STATUS_COLOR[status];
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px", borderRadius: 20,
      fontSize: 11, fontWeight: 700, fontFamily: "Space Mono, monospace",
      color, background: `color-mix(in srgb, ${color} 12%, transparent)`,
      border: `1px solid color-mix(in srgb, ${color} 35%, transparent)`, whiteSpace: "nowrap",
    }}>
      <span style={{ width: 7, height: 7, borderRadius: "50%", background: color }} />
      {status}
    </span>
  );
}

function PriorityBadge({ priority }: { priority: Priority | null }) {
  if (!priority) return <span style={{ color: "var(--muted)" }}>—</span>;
  const color = PRIORITY_COLOR[priority];
  return (
    <span style={{
      padding: "2px 9px", borderRadius: 6, fontSize: 10, fontWeight: 800, letterSpacing: 0.5,
      fontFamily: "Space Mono, monospace", color, background: `color-mix(in srgb, ${color} 14%, transparent)`,
      border: `1px solid color-mix(in srgb, ${color} 40%, transparent)`, textTransform: "uppercase",
    }}>{priority}</span>
  );
}

// Bike-model cell: lists every model/assembly that consumes a part in an
// expandable dropdown, showing each model's forecast demand contribution.
function ModelsCell({ models }: { models: ModelUsage[] }) {
  const [open, setOpen] = useState(false);

  if (!models || models.length === 0) return <span style={{ color: "var(--muted)" }}>—</span>;
  if (models.length === 1) {
    return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
        <DemandBadge value={models[0].demand} />
        {models[0].name}
      </span>
    );
  }

  return (
    <div style={{ position: "relative", display: "inline-block", maxWidth: 280 }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title={open ? "Hide models" : "Show all models"}
        style={{
          display: "inline-flex", alignItems: "center", gap: 6, maxWidth: "100%",
          background: open ? "color-mix(in srgb, var(--primary) 10%, transparent)" : "transparent",
          border: "1px solid var(--border)", borderRadius: 6, padding: "3px 8px",
          color: "var(--text)", fontSize: 12, fontFamily: "Barlow, sans-serif", cursor: "pointer",
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{models[0].name}</span>
        <span style={{
          flexShrink: 0, fontFamily: "Space Mono, monospace", fontSize: 10, fontWeight: 700,
          color: "var(--primary)", background: "color-mix(in srgb, var(--primary) 12%, transparent)",
          border: "1px solid color-mix(in srgb, var(--primary) 35%, transparent)", borderRadius: 10, padding: "0 6px",
        }}>+{models.length - 1}</span>
        <span style={{ flexShrink: 0, color: "var(--muted)", fontSize: 9 }}>{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <>
          {/* click-away backdrop */}
          <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 40 }} />
          <div
            style={{
              position: "absolute", top: "calc(100% + 4px)", left: 0, zIndex: 50, minWidth: 260, maxWidth: 360,
              maxHeight: 280, overflowY: "auto", background: "var(--card)", border: "1px solid var(--border)",
              borderRadius: 10, boxShadow: "0 8px 24px rgba(0,0,0,0.35)", padding: "6px 0",
            }}
          >
            <div style={{
              display: "flex", justifyContent: "space-between", gap: 8,
              padding: "4px 12px 8px", fontSize: 10, fontFamily: "Space Mono, monospace", letterSpacing: 1,
              textTransform: "uppercase", color: "var(--muted)", borderBottom: "1px solid var(--border)", marginBottom: 4,
            }}>
              <span>{models.length} Models / Assemblies</span>
              <span>Forecast Demand</span>
            </div>
            {models.map((m, i) => (
              <div key={`${m.name}-${i}`} style={{
                padding: "5px 12px", fontSize: 12, color: "var(--text)", fontFamily: "Barlow, sans-serif",
                display: "flex", gap: 8, alignItems: "center", justifyContent: "space-between",
              }}>
                <span style={{ display: "flex", gap: 8, alignItems: "baseline", minWidth: 0 }}>
                  <span style={{ color: "var(--muted)", fontFamily: "Space Mono, monospace", fontSize: 10, flexShrink: 0 }}>{i + 1}.</span>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name}</span>
                </span>
                <DemandBadge value={m.demand} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// Small badge showing the forecast demand a model contributes for a part.
function DemandBadge({ value }: { value: number }) {
  return (
    <span style={{
      flexShrink: 0, fontFamily: "Space Mono, monospace", fontSize: 10, fontWeight: 700,
      color: "var(--primary)", background: "color-mix(in srgb, var(--primary) 12%, transparent)",
      border: "1px solid color-mix(in srgb, var(--primary) 35%, transparent)", borderRadius: 10, padding: "1px 7px",
    }}>+{fmtN(value)}</span>
  );
}

function KpiCard({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent: string }) {
  return (
    <div className="kpi-card" style={{ "--accent-color": accent } as any}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value" style={{ color: accent }}>{value}</div>
      {sub && <div className="kpi-sub">{sub}</div>}
    </div>
  );
}

function defaultMonthValue(): string {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
}

type SortKey = "forecast" | "currentStock" | "shortage" | "recommendedBuy" | "itemName";
type SortDir = "asc" | "desc";

// --- Main component ----------------------------------------------------------

export default function SparePartsForecastingTab() {
  const [parts, setParts] = useState<PartRow[]>([]);
  const [spareData, setSpareData] = useState<SpareRecord[]>([]);
  const [productionForecasts, setProductionForecasts] = useState<ProductionForecast[]>([]);
  const [stockMap, setStockMap] = useState<Map<string, { stock: number; onOrder: number; committed: number; warehouse: number; name: string }>>(new Map());
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [monthValue, setMonthValue] = useState<string>(defaultMonthValue());

  // Table controls
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | StockStatus>("All");
  const [sortKey, setSortKey] = useState<SortKey>("shortage");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // BOM analysis control
  const [selectedFG, setSelectedFG] = useState<string>("");

  // Production forecast reasoning expand control
  const [expandedModel, setExpandedModel] = useState<string | null>(null);

  // Bike Production Planning (standalone, inventory-aware what-if tool)
  const [planRows, setPlanRows] = useState<{ id: number; model: string; qty: number }[]>([]);
  const [planCalculated, setPlanCalculated] = useState(false);
  const planIdRef = useRef(1);

  const stockChartRef = useRef<HTMLCanvasElement>(null);
  const statusChartRef = useRef<HTMLCanvasElement>(null);
  const chartInstances = useRef<Record<string, Chart | null>>({});

  const periodLabel = useMemo(() => {
    const [y, m] = monthValue.split("-");
    const idx = parseInt(m, 10) - 1;
    return `${MONTH_NAMES[idx] ?? ""} ${y}`;
  }, [monthValue]);

  const fetchData = useCallback(async (isRefresh = false) => {
    try {
      isRefresh ? setRefreshing(true) : setIsLoading(true);
      const date = `${monthValue}-01`;
      const res = await apiClient.get(`/api/leads/forecasts/sparePartForecast?date=${date}`);

      const payload: ApiPayload | undefined = res.data?.data;
      const fd = payload?.forecastData?.forecast_data;
      const parsed = typeof fd === "string" ? JSON.parse(fd) : fd;
      const prodForecasts: ProductionForecast[] = parsed?.production_forecasts ?? [];
      const stock: StockRecord[] = payload?.availableStock ?? [];

      // 1. Name lookup — populated from stock descriptions and spare component
      //    descriptions below (the API no longer ships a separate master list).
      const nameMap = new Map<string, string>();

      // 2. Aggregate inventory across warehouses by item code
      const sMap = new Map<string, { stock: number; onOrder: number; committed: number; warehouse: number; name: string }>();
      stock.forEach((r) => {
        const code = String(r.ItemCode ?? "").trim();
        if (!code) return;
        const cur = sMap.get(code) ?? { stock: 0, onOrder: 0, committed: 0, warehouse: 0, name: r.Description };
        cur.stock += Number(r["Warehouse Qty"]) || 0;
        cur.onOrder += Number(r["On Order Qty"]) || 0;
        cur.committed += Number(r["Committed Qty"]) || 0;
        cur.warehouse += Number(r["Warehouse Qty"]) || 0;
        if (r.Description && !nameMap.has(code)) nameMap.set(code, r.Description);
        sMap.set(code, cur);
      });

      // 3. Build the spare-records list and per-component demand map from the
      //    API's predictedSpareData (BOM-exploded demand per component, per
      //    bike model / assembly). Semi-finished assembly placeholders are
      //    excluded so they don't surface as phantom procurement shortages.
      const spare: SpareRecord[] = (payload?.predictedSpareData ?? []).filter(
        (s) => !isSemiFinished(s.component_code)
      );
      const demandMap = new Map<string, number>();
      spare.forEach((s) => {
        const code = String(s.component_code ?? "").trim();
        if (!code) return;
        demandMap.set(code, (demandMap.get(code) ?? 0) + (Number(s.predicted_demand) || 0));
        if (s.component_description && !nameMap.has(code)) nameMap.set(code, s.component_description);
      });

      // 4. component -> per-model usage (demand + BOM qty) that consume it
      const partModels = new Map<string, Map<string, ModelUsage>>();
      spare.forEach((s) => {
        const code = String(s.component_code ?? "").trim();
        if (!code) return;
        const fg = s.fg_description == null ? "" : String(s.fg_description).trim();
        if (fg === "") return;
        if (!partModels.has(code)) partModels.set(code, new Map());
        const m = partModels.get(code)!;
        const cur = m.get(fg) ?? { name: fg, demand: 0, qty: 0 };
        cur.demand += Number(s.predicted_demand) || 0;
        cur.qty += Number(s.component_qty) || 0;
        m.set(fg, cur);
      });

      // 5. Build normalised forecast part rows from the demand map
      const rows: PartRow[] = Array.from(demandMap.entries()).map(([code, forecast]) => {
        const inv = sMap.get(code);
        const currentStock = inv?.stock ?? 0;
        const onOrder = inv?.onOrder ?? 0;
        const committed = inv?.committed ?? 0;
        const warehouseQty = inv?.warehouse ?? 0;
        const shortage = Math.max(0, forecast - currentStock);
        const recommendedBuy = Math.max(0, forecast - currentStock - onOrder);
        const modelMap = partModels.get(code);
        const models = modelMap
          ? Array.from(modelMap.values()).sort((a, b) => b.demand - a.demand)
          : [];
        const modelsLabel = models.length === 0 ? "—" : models.length === 1 ? models[0].name : `${models[0].name} +${models.length - 1}`;
        return {
          itemCode: code,
          itemName: nameMap.get(code) || inv?.name || "—",
          forecast,
          currentStock,
          committed,
          onOrder,
          warehouseQty,
          shortage,
          recommendedBuy,
          status: classifyStatus(forecast, currentStock),
          priority: classifyPriority(forecast, currentStock),
          models,
          modelsLabel,
        };
      });

      setParts(rows);
      setSpareData(spare);
      setProductionForecasts(prodForecasts);
      setStockMap(new Map(Array.from(sMap.entries()).map(([k, v]) => [k, { stock: v.stock, onOrder: v.onOrder, committed: v.committed, warehouse: v.warehouse, name: nameMap.get(k) || v.name }])));
      setGeneratedAt(payload?.forecastData?.created_at ?? null);
      setError(null);
    } catch (err: any) {
      console.error("Error fetching spare parts forecast:", err);
      if (err?.response?.status === 404) {
        setParts([]); setSpareData([]); setProductionForecasts([]); setGeneratedAt(null);
        setError(`No spare part forecast found for ${periodLabel}.`);
      } else {
        setError("Failed to load spare parts forecast. Please try again.");
      }
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [monthValue, periodLabel]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // --- Inventory + demand summary ---
  const summary = useMemo(() => {
    let available = 0, low = 0, out = 0, excess = 0, needPurchase = 0;
    let totalForecast = 0, totalStock = 0, totalShortage = 0, totalBuy = 0;
    parts.forEach((p) => {
      totalForecast += p.forecast;
      totalStock += p.currentStock;
      totalShortage += p.shortage;
      totalBuy += p.recommendedBuy;
      if (p.shortage > 0) needPurchase++;
      switch (p.status) {
        case "Available": available++; break;
        case "Low Stock": low++; break;
        case "Out of Stock": out++; break;
        case "Excess": excess++; break;
      }
    });
    return { totalParts: parts.length, available, low, out, excess, needPurchase, totalForecast, totalStock, totalShortage, totalBuy };
  }, [parts]);

  // --- Purchase recommendations (parts with a shortage) ---
  const purchaseList = useMemo(() => {
    const order: Record<Priority, number> = { Critical: 0, High: 1, Medium: 2 };
    return parts
      .filter((p) => p.shortage > 0)
      .sort((a, b) => {
        const pa = a.priority ? order[a.priority] : 9;
        const pb = b.priority ? order[b.priority] : 9;
        if (pa !== pb) return pa - pb;
        return b.shortage - a.shortage;
      });
  }, [parts]);

  // --- Distinct bike models / assemblies from predicted spare data ---
  const fgOptions = useMemo(() => {
    const set = new Set<string>();
    spareData.forEach((s) => {
      const fg = s.fg_description;
      if (fg != null && String(fg).trim() !== "") set.add(String(fg));
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [spareData]);

  // default the BOM selector to a real bike model when data arrives
  useEffect(() => {
    if (fgOptions.length === 0) { setSelectedFG(""); return; }
    if (selectedFG && fgOptions.includes(selectedFG)) return;
    const realBike = fgOptions.find((f) => /^RV/i.test(f) && !/semi finished/i.test(f));
    setSelectedFG(realBike ?? fgOptions[0]);
  }, [fgOptions, selectedFG]);

  // --- BOM breakdown for the selected FG ---
  const bomBreakdown = useMemo(() => {
    if (!selectedFG) return [];
    return spareData
      .filter((s) => s.fg_description === selectedFG)
      .map((s) => {
        const code = String(s.component_code ?? "").trim();
        const inv = stockMap.get(code);
        const stock = inv?.stock ?? 0;
        const forecast = Number(s.predicted_demand) || 0;
        return {
          itemCode: code,
          itemName: s.component_description || inv?.name || code,
          bomQty: Number(s.component_qty) || 0,
          currentStock: stock,
          forecast,
          status: classifyStatus(forecast, stock),
        };
      })
      .sort((a, b) => b.forecast - a.forecast);
  }, [selectedFG, spareData, stockMap]);

  const bomShortageCount = useMemo(
    () => bomBreakdown.filter((b) => b.forecast > b.currentStock && b.forecast > 0).length,
    [bomBreakdown]
  );

  // Total BOM quantity (units of all parts needed to build one unit of the
  // selected model/assembly) — sum of per-component BOM quantities.
  const bomTotalQty = useMemo(
    () => bomBreakdown.reduce((acc, b) => acc + (Number(b.bomQty) || 0), 0),
    [bomBreakdown]
  );

  /* -------------------------------------------------------------------------
   * BIKE PRODUCTION PLANNING (standalone, inventory-aware)
   *
   * Answers: "With the current spare-parts inventory, how many of the planned
   * bikes can we actually manufacture?" — purely BOM-driven and shared-pool
   * aware (a part used by multiple models is drawn from one inventory pool and
   * never counted twice). This block is fully independent of the sections
   * above and reuses only their already-derived data (spareData, stockMap).
   * ---------------------------------------------------------------------- */

  // Model -> (component_code -> { qty, name }) bill of materials
  const modelBom = useMemo(() => {
    const map = new Map<string, Map<string, { qty: number; name: string }>>();
    spareData.forEach((s) => {
      const fg = s.fg_description == null ? "" : String(s.fg_description).trim();
      if (!fg) return;
      const code = String(s.component_code ?? "").trim();
      if (!code) return;
      if (!map.has(fg)) map.set(fg, new Map());
      const inner = map.get(fg)!;
      const cur = inner.get(code) ?? { qty: 0, name: s.component_description || code };
      cur.qty += Number(s.component_qty) || 0;
      inner.set(code, cur);
    });
    return map;
  }, [spareData]);

  // Live computation of feasible production + shortages from the current plan
  const planResults = useMemo(() => {
    const active = planRows.filter((r) => r.model && (Number(r.qty) || 0) > 0);
    if (active.length === 0) return null;

    // 1. Total required per part across all selected models (one shared pool)
    const required = new Map<string, { name: string; required: number; models: Set<string> }>();
    active.forEach((row) => {
      const bom = modelBom.get(row.model);
      if (!bom) return;
      const qty = Number(row.qty) || 0;
      bom.forEach((info, code) => {
        if (info.qty <= 0) return;
        const cur = required.get(code) ?? { name: info.name, required: 0, models: new Set<string>() };
        cur.required += qty * info.qty;
        cur.models.add(row.model);
        required.set(code, cur);
      });
    });

    // 2. Shortage analysis: total required vs warehouse stock (shared pool)
    const shortages = Array.from(required.entries())
      .map(([code, r]) => {
        const available = stockMap.get(code)?.warehouse ?? 0;
        return {
          itemCode: code,
          itemName: stockMap.get(code)?.name || r.name || code,
          required: r.required,
          available,
          shortage: Math.max(0, r.required - available),
          models: Array.from(r.models),
        };
      })
      .filter((s) => s.shortage > 0)
      .sort((a, b) => b.shortage - a.shortage);

    // 3. Feasible production per model via greedy allocation from a single
    //    remaining-stock pool. Parts consumed by an earlier model reduce the
    //    pool for later models, so no stock is ever double counted.
    const remaining = new Map<string, number>();
    required.forEach((_r, code) => remaining.set(code, stockMap.get(code)?.warehouse ?? 0));

    const perModel = active.map((row) => {
      const bom = modelBom.get(row.model);
      const requested = Number(row.qty) || 0;
      let cap = requested;
      let limitName = "";
      let limitCode = "";
      let limitAvail = 0;
      let limitBomQty = 0;
      let limitCap = Infinity;
      if (bom) {
        bom.forEach((info, code) => {
          if (info.qty <= 0) return;
          const avail = remaining.get(code) ?? 0;
          const buildable = Math.floor(avail / info.qty);
          if (buildable < limitCap) {
            limitCap = buildable;
            limitName = stockMap.get(code)?.name || info.name || code;
            limitCode = code;
            limitAvail = avail;
            limitBomQty = info.qty;
          }
          cap = Math.min(cap, buildable);
        });
      }
      const possible = Math.max(0, Math.min(requested, cap));
      // deduct what this model actually consumes from the shared pool
      if (bom) {
        bom.forEach((info, code) => {
          if (info.qty <= 0) return;
          const avail = remaining.get(code) ?? 0;
          remaining.set(code, avail - possible * info.qty);
        });
      }
      const status: "Available" | "Partial" | "Shortage" =
        possible >= requested ? "Available" : possible > 0 ? "Partial" : "Shortage";
      return {
        model: row.model,
        requested,
        possible,
        status,
        limitingPart: possible >= requested ? "" : limitName,
        limitingCode: possible >= requested ? "" : limitCode,
        limitingAvail: limitAvail,
        limitingBomQty: limitBomQty,
      };
    });

    const totalRequested = perModel.reduce((a, p) => a + p.requested, 0);
    const totalPossible = perModel.reduce((a, p) => a + p.possible, 0);
    return { perModel, shortages, totalRequested, totalPossible };
  }, [planRows, modelBom, stockMap]);

  const planReady = useMemo(
    () => planRows.filter((r) => r.model && (Number(r.qty) || 0) > 0).length > 0,
    [planRows]
  );

  const addPlanRow = useCallback(() => {
    setPlanRows((rows) => [...rows, { id: planIdRef.current++, model: "", qty: 0 }]);
  }, []);
  const updatePlanRow = useCallback((id: number, patch: Partial<{ model: string; qty: number }>) => {
    setPlanRows((rows) => rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }, []);
  const removePlanRow = useCallback((id: number) => {
    setPlanRows((rows) => rows.filter((r) => r.id !== id));
  }, []);
  const clearPlan = useCallback(() => {
    setPlanRows([]);
    setPlanCalculated(false);
  }, []);

  // --- Production forecast summary (bike models) ---
  const productionSummary = useMemo(() => {
    const sorted = [...productionForecasts].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
    const totalUnits = sorted.reduce((acc, p) => acc + (Number(p.value) || 0), 0);
    const activeModels = sorted.filter((p) => (Number(p.value) || 0) > 0).length;
    return { sorted, totalUnits, activeModels, modelCount: sorted.length };
  }, [productionForecasts]);

  // --- Filtered + sorted detailed table ---
  const filteredParts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const dir = sortDir === "asc" ? 1 : -1;
    return parts
      .filter((p) => {
        if (q && !(`${p.itemCode} ${p.itemName} ${p.modelsLabel}`.toLowerCase().includes(q))) return false;
        if (statusFilter !== "All" && p.status !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortKey === "itemName") return a.itemName.localeCompare(b.itemName) * dir;
        return ((a[sortKey] as number) - (b[sortKey] as number)) * dir;
      });
  }, [parts, search, statusFilter, sortKey, sortDir]);

  const toggleSort = useCallback((key: SortKey) => {
    setSortKey((prev) => {
      if (prev === key) { setSortDir((dd) => (dd === "asc" ? "desc" : "asc")); return prev; }
      setSortDir(key === "itemName" ? "asc" : "desc");
      return key;
    });
  }, []);
  const sortArrow = (key: SortKey) => (sortKey === key ? (sortDir === "asc" ? " ▲" : " ▼") : "");

  // --- Charts ---
  const destroyChart = useCallback((key: string) => {
    if (chartInstances.current[key]) { chartInstances.current[key]!.destroy(); chartInstances.current[key] = null; }
  }, []);

  useEffect(() => {
    if (isLoading || parts.length === 0) return;

    // Stock vs Forecast — top 12 by forecast demand
    if (stockChartRef.current) {
      destroyChart("stock");
      const top = [...parts].sort((a, b) => b.forecast - a.forecast).slice(0, 12);
      chartInstances.current["stock"] = new Chart(stockChartRef.current, {
        type: "bar",
        data: {
          labels: top.map((p) => (p.itemName !== "—" ? p.itemName : p.itemCode)),
          datasets: [
            { label: "Current Stock", data: top.map((p) => p.currentStock), backgroundColor: "rgba(43,168,162,0.55)", borderColor: "#2BA8A2", borderWidth: 1.5, borderRadius: 5 },
            { label: "Forecast Demand", data: top.map((p) => p.forecast), backgroundColor: "rgba(239,108,74,0.5)", borderColor: "#EF6C4A", borderWidth: 1.5, borderRadius: 5 },
          ],
        },
        options: {
          responsive: true, maintainAspectRatio: false, indexAxis: "y" as const,
          plugins: { legend: { labels: { color: "#6B8E8C", font: { family: "Space Mono", size: 10 } } } },
          scales: {
            x: { ticks: { color: "#6B8E8C", font: { family: "Space Mono", size: 9 }, callback: (v: any) => fmtN(v) }, grid: { color: "rgba(43,168,162,0.06)" }, beginAtZero: true },
            y: { ticks: { color: "#6B8E8C", font: { family: "Space Mono", size: 9 } }, grid: { display: false } },
          },
        } as any,
      });
    }

    // Stock status distribution doughnut
    if (statusChartRef.current) {
      destroyChart("status");
      chartInstances.current["status"] = new Chart(statusChartRef.current, {
        type: "doughnut",
        data: {
          labels: ["Available", "Low Stock", "Out of Stock", "Excess"],
          datasets: [{
            data: [summary.available, summary.low, summary.out, summary.excess],
            backgroundColor: ["rgba(43,168,162,0.75)", "rgba(245,176,65,0.75)", "rgba(239,108,74,0.8)", "rgba(90,169,230,0.75)"],
            borderColor: ["#2BA8A2", "#F5B041", "#EF6C4A", "#5AA9E6"],
            borderWidth: 1.5,
          }],
        },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: "60%",
          plugins: { legend: { position: "bottom", labels: { color: "#6B8E8C", font: { family: "Space Mono", size: 10 }, padding: 12 } } },
        } as any,
      });
    }

    return () => { destroyChart("stock"); destroyChart("status"); };
  }, [parts, isLoading, summary, destroyChart]);

  // --- Render states ---
  if (isLoading) {
    return <div style={{ padding: 40 }}><div className="skeleton skeleton-chart" style={{ height: 400 }} /></div>;
  }

  const hasData = parts.length > 0;

  return (
    <div>
      {/* Header / month picker / refresh */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 20 }}>
        <div>
          <h2 style={{ margin: 0, fontFamily: "Barlow Condensed, sans-serif", fontSize: 26, fontWeight: 800, color: "var(--text)", letterSpacing: 0.5 }}>Spare Parts Forecasting</h2>
          <p style={{ margin: "2px 0 0", fontSize: 11, color: "var(--muted)", fontFamily: "Space Mono, monospace", letterSpacing: 1, textTransform: "uppercase" }}>Demand · Inventory · BOM · Purchase Planning · {periodLabel}</p>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
          <div>
            <div className="filter-label">Forecast Month</div>
            <input type="month" value={monthValue} onChange={(e) => setMonthValue(e.target.value)} className="filter-select" style={{ colorScheme: "dark" as any }} />
          </div>
          <button onClick={() => fetchData(true)} disabled={refreshing} className="meta-pill"
            style={{ cursor: refreshing ? "wait" : "pointer", color: "var(--primary)", border: "1px solid var(--primary)", background: "transparent", fontWeight: 700, opacity: refreshing ? 0.6 : 1 }}>
            {refreshing ? "REFRESHING…" : "↻ REFRESH"}
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: 40, textAlign: "center", border: "1px dashed var(--border)", borderRadius: 16, marginBottom: 20 }}>
          <p style={{ color: "var(--muted)", fontFamily: "Space Mono, monospace", marginBottom: 16, fontSize: 13 }}>{error}</p>
          <button onClick={() => fetchData()} className="meta-pill" style={{ cursor: "pointer", color: "var(--primary)", border: "1px solid var(--primary)", background: "transparent" }}>RETRY</button>
        </div>
      )}

      {!error && hasData && (
        <>
          {/* ── SECTION 1: STOCK AVAILABILITY OVERVIEW ── */}
          <div className="kpi-row" style={{ gridTemplateColumns: "repeat(6, 1fr)" }}>
            <KpiCard label="Total Spare Parts" value={fmtN(summary.totalParts)} sub="Forecasted SKUs" accent="var(--primary)" />
            <KpiCard label="Available Stock" value={fmtN(summary.available)} sub="Covers forecast" accent="var(--green)" />
            <KpiCard label="Low Stock" value={fmtN(summary.low)} sub="Below forecast need" accent="var(--amber)" />
            <KpiCard label="Out of Stock" value={fmtN(summary.out)} sub="Zero / negative qty" accent="var(--red)" />
            <KpiCard label="Excess Inventory" value={fmtN(summary.excess)} sub={`≥ ${EXCESS_MULTIPLE}× forecast`} accent="var(--sky-blue)" />
            <KpiCard label="Total Shortage" value={fmtN(summary.totalShortage)} sub="Units short vs forecast" accent="#FF8A3D" />
          </div>

          {/* ── SECTION 1.5: BIKE PRODUCTION FORECAST (AI) ── */}
          {productionSummary.modelCount > 0 && (
            <div className="table-card" style={{ marginBottom: 28 }}>
              <div className="table-header" style={{ flexWrap: "wrap", gap: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span style={{ fontSize: 18 }}>🏭</span>
                  <h3 className="section-title" style={{ margin: 0 }}>Bike Production Forecast — {periodLabel}</h3>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <span className="section-tag">{fmtN(productionSummary.activeModels)} ACTIVE MODELS</span>
                  <span className="section-tag" style={{ color: "var(--primary)", borderColor: "color-mix(in srgb, var(--primary) 40%, transparent)", background: "color-mix(in srgb, var(--primary) 8%, transparent)" }}>
                    {fmtN(productionSummary.totalUnits)} UNITS PLANNED
                  </span>
                </div>
              </div>
              <p style={{ color: "var(--muted)", fontFamily: "Space Mono, monospace", fontSize: 11, margin: "0", padding: "12px 24px 0" }}>
                Forecasted production volume per bike model. Spare-part demand below is derived from these volumes via the bill of materials. Click a row to view the model's forecast reasoning.
              </p>
              <div style={{ overflowX: "auto" }}>
                <table className="data-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th>Bike Model</th>
                      <th style={{ textAlign: "right" }}>Forecast Units</th>
                      <th style={{ textAlign: "right" }}>Share</th>
                      <th>Forecast Reasoning</th>
                    </tr>
                  </thead>
                  <tbody>
                    {productionSummary.sorted.map((p, i) => {
                      const val = Number(p.value) || 0;
                      const share = productionSummary.totalUnits > 0 ? (val / productionSummary.totalUnits) * 100 : 0;
                      const open = expandedModel === p.name;
                      const hasReason = !!(p.thought_process && p.thought_process.trim());
                      return (
                        <tr key={`${p.name}-${i}`}
                          onClick={() => hasReason && setExpandedModel(open ? null : p.name)}
                          style={{ cursor: hasReason ? "pointer" : "default", borderLeft: `3px solid ${val > 0 ? "var(--primary)" : "var(--border)"}` }}>
                          <td style={{ fontWeight: 700, color: val > 0 ? "var(--text)" : "var(--muted)" }}>
                            {hasReason && <span style={{ marginRight: 8, color: "var(--muted)", fontSize: 10 }}>{open ? "▼" : "▶"}</span>}
                            {p.name}
                          </td>
                          <td className="num" style={{ textAlign: "right", fontWeight: 700, color: val > 0 ? "var(--primary)" : "var(--muted)" }}>{fmtN(val)}</td>
                          <td className="num" style={{ textAlign: "right", color: "var(--muted)" }}>{share > 0 ? `${share.toFixed(1)}%` : "—"}</td>
                          <td style={{ fontSize: 12, color: "var(--muted)", maxWidth: 480 }}>
                            {hasReason
                              ? (open
                                  ? <span style={{ color: "var(--text)", lineHeight: 1.5 }}>{p.thought_process}</span>
                                  : <span style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.thought_process}</span>)
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ── SECTION 1.6: BIKE PRODUCTION PLANNING (standalone, inventory-aware) ── */}
          <div className="table-card" style={{ marginBottom: 28, border: "1px solid color-mix(in srgb, var(--primary) 30%, transparent)" }}>
            <div className="table-header" style={{ flexWrap: "wrap", gap: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 18 }}>🛠️</span>
                <h3 className="section-title" style={{ margin: 0 }}>Bike Production Planning</h3>
              </div>
              <span className="section-tag" style={{ color: "var(--primary)", borderColor: "color-mix(in srgb, var(--primary) 40%, transparent)", background: "color-mix(in srgb, var(--primary) 8%, transparent)" }}>
                WHAT-IF · STOCK DRIVEN
              </span>
            </div>
            <p style={{ color: "var(--muted)", fontFamily: "Space Mono, monospace", fontSize: 11, margin: 0, padding: "12px 24px 0", lineHeight: 1.5 }}>
              Select the bike models planned for production and their target quantities to see how many can actually be built from the <strong>current spare-parts inventory</strong>. Calculation is fully BOM-driven; shared components are drawn from a single inventory pool, so no part is counted twice across models.
            </p>

            {/* input rows */}
            <div style={{ padding: "16px 24px" }}>
              {planRows.length === 0 && (
                <p style={{ color: "var(--muted)", fontFamily: "Space Mono, monospace", fontSize: 12, margin: "0 0 12px" }}>
                  No bike models added yet. Click “+ Add Bike Model” to start planning.
                </p>
              )}

              {planRows.map((row) => {
                const usedModels = planRows.filter((r) => r.id !== row.id).map((r) => r.model);
                const opts = fgOptions.filter((f) => f === row.model || !usedModels.includes(f));
                return (
                  <div key={row.id} style={{ display: "flex", gap: 12, alignItems: "flex-end", marginBottom: 10, flexWrap: "wrap" }}>
                    <div style={{ flex: "1 1 280px", minWidth: 220 }}>
                      <div className="filter-label">Bike Model</div>
                      <select className="filter-select" style={{ width: "100%" }} value={row.model}
                        onChange={(e) => updatePlanRow(row.id, { model: e.target.value })}>
                        <option value="">Select a model…</option>
                        {opts.map((f) => <option key={f} value={f}>{f}</option>)}
                      </select>
                    </div>
                    <div style={{ width: 170 }}>
                      <div className="filter-label">Production Qty</div>
                      <input type="number" min={0} value={row.qty || ""} placeholder="0"
                        onChange={(e) => updatePlanRow(row.id, { qty: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                        style={{ width: "100%", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 6, color: "var(--text)", padding: "8px 12px", fontSize: 13, fontFamily: "Space Mono, monospace", outline: "none" }} />
                    </div>
                    <button onClick={() => removePlanRow(row.id)} title="Remove model"
                      style={{ background: "transparent", border: "1px solid color-mix(in srgb, var(--red) 40%, transparent)", borderRadius: 6, color: "var(--red)", padding: "8px 14px", fontSize: 12, cursor: "pointer", fontFamily: "Space Mono, monospace" }}>✕</button>
                  </div>
                );
              })}

              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 4 }}>
                <button onClick={addPlanRow} disabled={fgOptions.length === 0}
                  style={{ background: "transparent", border: "1px solid var(--border)", borderRadius: 6, color: "var(--text)", padding: "8px 14px", fontSize: 12, cursor: fgOptions.length === 0 ? "not-allowed" : "pointer", fontFamily: "Space Mono, monospace", opacity: fgOptions.length === 0 ? 0.5 : 1 }}>+ Add Bike Model</button>
                <button onClick={() => setPlanCalculated(true)} disabled={!planReady}
                  className="meta-pill" style={{ cursor: planReady ? "pointer" : "not-allowed", color: "var(--primary)", border: "1px solid var(--primary)", background: "transparent", fontWeight: 700, opacity: planReady ? 1 : 0.5 }}>CALCULATE</button>
                {planRows.length > 0 && (
                  <button onClick={clearPlan}
                    style={{ background: "transparent", border: "1px solid var(--border)", borderRadius: 6, color: "var(--muted)", padding: "8px 14px", fontSize: 12, cursor: "pointer", fontFamily: "Space Mono, monospace" }}>Clear ✕</button>
                )}
              </div>
            </div>

            {/* results — update live once Calculate has been pressed */}
            {planCalculated && planResults && (
              <>
                {/* Production Summary */}
                <div style={{ borderTop: "1px solid var(--border)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, padding: "14px 24px 4px" }}>
                    <h4 style={{ margin: 0, fontFamily: "Barlow Condensed, sans-serif", fontSize: 18, fontWeight: 800, color: "var(--text)" }}>Production Summary</h4>
                    <span className="section-tag" style={{ color: "var(--primary)", borderColor: "color-mix(in srgb, var(--primary) 40%, transparent)", background: "color-mix(in srgb, var(--primary) 8%, transparent)" }}>
                      {fmtN(planResults.totalPossible)} / {fmtN(planResults.totalRequested)} UNITS FEASIBLE
                    </span>
                  </div>
                  <div style={{ overflowX: "auto" }}>
                    <table className="data-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                      <thead>
                        <tr>
                          <th>Bike Model</th>
                          <th style={{ textAlign: "right" }}>Requested Qty</th>
                          <th style={{ textAlign: "right" }}>Possible Production</th>
                          <th>Limiting Component</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {planResults.perModel.map((p, i) => {
                          const color = p.status === "Available" ? "var(--green)" : p.status === "Partial" ? "var(--amber)" : "var(--red)";
                          return (
                            <tr key={`${p.model}-${i}`} style={{ borderLeft: `3px solid ${color}` }}>
                              <td style={{ fontWeight: 700, color: "var(--text)" }}>{p.model}</td>
                              <td className="num" style={{ textAlign: "right" }}>{fmtN(p.requested)}</td>
                              <td className="num" style={{ textAlign: "right", fontWeight: 700, color }}>{fmtN(p.possible)}</td>
                              <td style={{ fontSize: 12, color: "var(--muted)" }}>
                                {p.limitingPart ? (
                                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                                    <span style={{ color: "var(--text)", fontWeight: 600 }}>{p.limitingPart}</span>
                                    <span style={{ fontFamily: "Space Mono, monospace", fontSize: 10, color: "var(--muted)" }}>
                                      {p.limitingCode} · {fmtN(p.limitingAvail)} in stock ÷ {fmtN(p.limitingBomQty)}/bike
                                    </span>
                                  </div>
                                ) : "—"}
                              </td>
                              <td>
                                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px", borderRadius: 20, fontSize: 11, fontWeight: 700, fontFamily: "Space Mono, monospace", color, background: `color-mix(in srgb, ${color} 12%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 35%, transparent)`, whiteSpace: "nowrap" }}>
                                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: color }} />{p.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Parts Shortage Analysis */}
                <div style={{ borderTop: "1px solid var(--border)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, padding: "14px 24px 4px" }}>
                    <h4 style={{ margin: 0, fontFamily: "Barlow Condensed, sans-serif", fontSize: 18, fontWeight: 800, color: "var(--text)" }}>Parts Shortage Analysis</h4>
                    <span className="section-tag" style={{ color: planResults.shortages.length ? "var(--red)" : "var(--green)", borderColor: `color-mix(in srgb, ${planResults.shortages.length ? "var(--red)" : "var(--green)"} 40%, transparent)`, background: `color-mix(in srgb, ${planResults.shortages.length ? "var(--red)" : "var(--green)"} 8%, transparent)` }}>
                      {planResults.shortages.length} PART{planResults.shortages.length === 1 ? "" : "S"} SHORT
                    </span>
                  </div>
                  {planResults.shortages.length === 0 ? (
                    <p style={{ color: "var(--green)", fontFamily: "Space Mono, monospace", fontSize: 13, padding: "8px 24px 18px" }}>✓ Current inventory fully covers the requested production plan.</p>
                  ) : (
                    <div style={{ overflowX: "auto" }}>
                      <table className="data-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                        <thead>
                          <tr>
                            <th>Spare Part</th><th>Part No.</th>
                            <th style={{ textAlign: "right" }}>Required Qty</th>
                            <th style={{ textAlign: "right" }}>Available Stock</th>
                            <th style={{ textAlign: "right" }}>Shortage</th>
                            <th>Impacted Bike Models</th>
                          </tr>
                        </thead>
                        <tbody>
                          {planResults.shortages.map((s, i) => (
                            <tr key={`${s.itemCode}-${i}`} style={{ borderLeft: "3px solid var(--red)" }}>
                              <td style={{ fontWeight: 700, color: "var(--text)" }}>{s.itemName}</td>
                              <td style={{ fontFamily: "Space Mono, monospace", fontSize: 11, color: "var(--muted)" }}>{s.itemCode}</td>
                              <td className="num" style={{ textAlign: "right" }}>{fmtN(s.required)}</td>
                              <td className="num" style={{ textAlign: "right", color: s.available <= 0 ? "var(--red)" : "var(--text)" }}>{fmtN(s.available)}</td>
                              <td className="num" style={{ textAlign: "right", color: "var(--red)", fontWeight: 700 }}>{fmtN(s.shortage)}</td>
                              <td style={{ fontSize: 12, color: "var(--muted)" }}>{s.models.join(", ")}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* ── SECTION 2: PURCHASE RECOMMENDATIONS (most prominent) ── */}
          <div style={{ background: "color-mix(in srgb, var(--red) 5%, var(--card))", border: "1px solid color-mix(in srgb, var(--red) 30%, transparent)", borderRadius: 24, padding: 24, marginBottom: 28, boxShadow: "0 0 24px color-mix(in srgb, var(--red) 8%, transparent)" }}>
            <div className="section-header" style={{ marginBottom: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 20 }}>🚨</span>
                <h3 className="section-title" style={{ margin: 0, color: "var(--red)" }}>Critical Purchase Required</h3>
              </div>
              <span className="section-tag" style={{ color: "var(--red)", borderColor: "color-mix(in srgb, var(--red) 40%, transparent)", background: "color-mix(in srgb, var(--red) 8%, transparent)" }}>
                {purchaseList.length} PART{purchaseList.length === 1 ? "" : "S"} · BUY {fmtN(summary.totalBuy)} UNITS
              </span>
            </div>
            <p style={{ color: "var(--muted)", fontFamily: "Space Mono, monospace", fontSize: 11, margin: "0 0 14px" }}>
              Parts where forecast demand for {periodLabel} exceeds available inventory. Recommended buy is net of incoming purchase orders.
            </p>
            {purchaseList.length === 0 ? (
              <p style={{ color: "var(--green)", fontFamily: "Space Mono, monospace", fontSize: 13, padding: "8px 0" }}>✓ No purchase action required. Available inventory covers forecast demand for all parts.</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="data-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr>
                      <th>Spare Part</th><th>Part No.</th><th>Bike Model</th>
                      <th style={{ textAlign: "right" }}>Current Stock</th>
                      <th style={{ textAlign: "right" }}>On Order</th>
                      <th style={{ textAlign: "right" }}>Forecast Req</th>
                      <th style={{ textAlign: "right" }}>Shortage</th>
                      <th style={{ textAlign: "right" }}>Recommended Buy</th>
                      <th>Priority</th>
                    </tr>
                  </thead>
                  <tbody>
                    {purchaseList.slice(0, 50).map((p, i) => (
                      <tr key={`${p.itemCode}-${i}`}>
                        <td style={{ fontWeight: 700, color: "var(--text)" }}>{p.itemName}</td>
                        <td style={{ fontFamily: "Space Mono, monospace", fontSize: 11, color: "var(--muted)" }}>{p.itemCode}</td>
                        <td><ModelsCell models={p.models} /></td>
                        <td className="num" style={{ textAlign: "right", color: p.currentStock <= 0 ? "var(--red)" : "var(--text)" }}>{fmtN(p.currentStock)}</td>
                        <td className="num" style={{ textAlign: "right", color: "var(--muted)" }}>{p.onOrder > 0 ? fmtN(p.onOrder) : "—"}</td>
                        <td className="num" style={{ textAlign: "right" }}>{fmtN(p.forecast)}</td>
                        <td className="num" style={{ textAlign: "right", color: "var(--red)", fontWeight: 700 }}>{fmtN(p.shortage)}</td>
                        <td className="num" style={{ textAlign: "right", fontWeight: 700, color: "var(--primary)" }}>{p.recommendedBuy > 0 ? fmtN(p.recommendedBuy) : "—"}</td>
                        <td><PriorityBadge priority={p.priority} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {purchaseList.length > 50 && (
                  <p style={{ color: "var(--muted)", fontFamily: "Space Mono, monospace", fontSize: 11, marginTop: 10, textAlign: "right" }}>
                    Showing top 50 of {fmtN(purchaseList.length)} parts requiring purchase. Use the table below to view all.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* ── SECTION 3: VISUAL OVERVIEW ── */}
          <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr", gap: 16, marginBottom: 28 }}>
            <div className="chart-card" style={{ padding: 20 }}>
              <div className="section-header"><h3 className="section-title" style={{ margin: 0 }}>Stock vs Forecast — Top 12 Parts</h3></div>
              <div style={{ height: 380 }}><canvas ref={stockChartRef} /></div>
            </div>
            <div className="chart-card" style={{ padding: 20 }}>
              <div className="section-header"><h3 className="section-title" style={{ margin: 0 }}>Inventory Status Mix</h3></div>
              <div style={{ height: 380 }}><canvas ref={statusChartRef} /></div>
            </div>
          </div>

          {/* ── SECTION 4: BOM-BASED BIKE MODEL ANALYSIS ── */}
          <div className="table-card" style={{ marginBottom: 28 }}>
            <div className="table-header" style={{ flexWrap: "wrap", gap: 12 }}>
              <h3 className="section-title" style={{ margin: 0 }}>Bike Model Spare Parts Requirement (BOM)</h3>
              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                {bomShortageCount > 0 && (
                  <span className="section-tag" style={{ color: "var(--red)", borderColor: "color-mix(in srgb, var(--red) 40%, transparent)", background: "color-mix(in srgb, var(--red) 8%, transparent)" }}>{bomShortageCount} AT RISK</span>
                )}
                <span className="section-tag">{bomBreakdown.length} COMPONENTS</span>
                <span className="section-tag" style={{ color: "var(--primary)", borderColor: "color-mix(in srgb, var(--primary) 40%, transparent)", background: "color-mix(in srgb, var(--primary) 8%, transparent)" }}>{fmtN(bomTotalQty)} TOTAL BOM QTY / BIKE</span>
              </div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, padding: "16px 24px", borderBottom: "1px solid var(--border)", alignItems: "flex-end" }}>
              <div style={{ minWidth: 280 }}>
                <div className="filter-label">Bike Model / Assembly</div>
                <select className="filter-select" value={selectedFG} onChange={(e) => setSelectedFG(e.target.value)} style={{ minWidth: 280 }}>
                  {fgOptions.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
            </div>
            <div style={{ overflowX: "auto", maxHeight: 440, overflowY: "auto" }}>
              <table className="data-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th>Spare Part</th><th>Part No.</th>
                    <th style={{ textAlign: "right" }}>BOM Qty</th>
                    <th style={{ textAlign: "right" }}>Current Stock</th>
                    <th style={{ textAlign: "right" }}>Forecast Need</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {bomBreakdown.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: "center", padding: 30, color: "var(--muted)", fontFamily: "Space Mono, monospace" }}>No BOM components found for this selection.</td></tr>
                  ) : bomBreakdown.map((b, i) => (
                    <tr key={`${b.itemCode}-${i}`} style={{ borderLeft: `3px solid ${STATUS_COLOR[b.status]}` }}>
                      <td style={{ fontWeight: 700, color: "var(--text)" }}>{b.itemName}</td>
                      <td style={{ fontFamily: "Space Mono, monospace", fontSize: 11, color: "var(--muted)" }}>{b.itemCode}</td>
                      <td className="num" style={{ textAlign: "right" }}>{fmtN(b.bomQty)}</td>
                      <td className="num" style={{ textAlign: "right", color: b.currentStock <= 0 ? "var(--red)" : "var(--text)" }}>{fmtN(b.currentStock)}</td>
                      <td className="num" style={{ textAlign: "right" }}>{b.forecast > 0 ? fmtN(b.forecast) : "—"}</td>
                      <td><StatusBadge status={b.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* ── SECTION 5: DETAILED FORECAST + INVENTORY TABLE ── */}
          <div className="table-card">
            <div className="table-header" style={{ flexWrap: "wrap", gap: 12 }}>
              <h3 className="section-title" style={{ margin: 0 }}>Spare Part Forecast & Inventory Details</h3>
              <span className="section-tag">{filteredParts.length} / {parts.length} PARTS</span>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, padding: "16px 24px", borderBottom: "1px solid var(--border)", alignItems: "flex-end" }}>
              <div style={{ flex: "1 1 240px", minWidth: 200 }}>
                <div className="filter-label">Search</div>
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Item code, name or model…"
                  style={{ width: "100%", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 6, color: "var(--text)", padding: "8px 12px", fontSize: 13, fontFamily: "Barlow, sans-serif", outline: "none" }} />
              </div>
              <div>
                <div className="filter-label">Stock Status</div>
                <select className="filter-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)}>
                  <option value="All">All Statuses</option>
                  <option value="Out of Stock">Out of Stock</option>
                  <option value="Low Stock">Low Stock</option>
                  <option value="Available">Available</option>
                  <option value="Excess">Excess</option>
                </select>
              </div>
              {(search || statusFilter !== "All") && (
                <button onClick={() => { setSearch(""); setStatusFilter("All"); }}
                  style={{ background: "transparent", border: "1px solid var(--border)", borderRadius: 6, color: "var(--muted)", padding: "8px 12px", fontSize: 12, cursor: "pointer", fontFamily: "Space Mono, monospace" }}>Clear ✕</button>
              )}
            </div>

            <div style={{ overflowX: "auto" }}>
              <table className="data-table" style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr>
                    <th style={{ cursor: "pointer", userSelect: "none" }} onClick={() => toggleSort("itemName")}>Spare Part{sortArrow("itemName")}</th>
                    <th>Part No.</th><th>Bike Model</th>
                    <th style={{ textAlign: "right", cursor: "pointer", userSelect: "none" }} onClick={() => toggleSort("currentStock")}>Current Stock{sortArrow("currentStock")}</th>
                    <th style={{ textAlign: "right", cursor: "pointer", userSelect: "none" }} onClick={() => toggleSort("forecast")}>Forecast Demand{sortArrow("forecast")}</th>
                    <th style={{ textAlign: "right", cursor: "pointer", userSelect: "none" }} onClick={() => toggleSort("shortage")}>Shortage{sortArrow("shortage")}</th>
                    <th style={{ textAlign: "right", cursor: "pointer", userSelect: "none" }} onClick={() => toggleSort("recommendedBuy")}>Recommended Buy{sortArrow("recommendedBuy")}</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredParts.length === 0 ? (
                    <tr><td colSpan={8} style={{ textAlign: "center", padding: 30, color: "var(--muted)", fontFamily: "Space Mono, monospace" }}>No parts match the selected filters.</td></tr>
                  ) : filteredParts.map((p, i) => (
                    <tr key={`${p.itemCode}-${i}`} style={{ borderLeft: `3px solid ${STATUS_COLOR[p.status]}` }}>
                      <td style={{ fontWeight: 700, color: "var(--text)" }}>{p.itemName}</td>
                      <td style={{ fontFamily: "Space Mono, monospace", fontSize: 11, color: "var(--muted)" }}>{p.itemCode}</td>
                      <td><ModelsCell models={p.models} /></td>
                      <td className="num" style={{ textAlign: "right", color: p.currentStock <= 0 ? "var(--red)" : "var(--text)" }}>{fmtN(p.currentStock)}</td>
                      <td className="num" style={{ textAlign: "right" }}>{fmtN(p.forecast)}</td>
                      <td className="num" style={{ textAlign: "right", fontWeight: 700, color: p.shortage > 0 ? "var(--red)" : "var(--muted)" }}>{p.shortage > 0 ? fmtN(p.shortage) : "—"}</td>
                      <td className="num" style={{ textAlign: "right", fontWeight: 700, color: p.recommendedBuy > 0 ? "var(--primary)" : "var(--muted)" }}>{p.recommendedBuy > 0 ? fmtN(p.recommendedBuy) : "—"}</td>
                      <td><StatusBadge status={p.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {generatedAt && (
            <div style={{ marginTop: 12, fontSize: 10, color: "var(--muted)", fontFamily: "Space Mono, monospace", textAlign: "right" }}>
              Forecast generated: {new Date(generatedAt).toLocaleString("en-IN")}
            </div>
          )}
        </>
      )}

      {!error && !hasData && (
        <div style={{ padding: 60, textAlign: "center", border: "1px dashed var(--border)", borderRadius: 16 }}>
          <p style={{ color: "var(--muted)", fontFamily: "Space Mono, monospace", fontSize: 13 }}>No forecast data available for {periodLabel}.</p>
        </div>
      )}
    </div>
  );
}
