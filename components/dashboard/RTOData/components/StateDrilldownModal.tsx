"use client";

import React, { useEffect, useRef, useMemo } from "react";
import Chart from "chart.js/auto";
import { ProcessedRTORecord, BRANDS, BRAND_COLORS, Brand } from "../utils/rtoTransformers";
import { ViewMode } from "../hooks/useRTOData";
import { fmtN } from "../../shared";
import { X } from "lucide-react";

interface StateDrilldownModalProps {
  state: string;
  monthlyData: ProcessedRTORecord[];
  ytdData: ProcessedRTORecord[];
  viewMode: ViewMode;
  onToggleView: (mode: ViewMode) => void;
  onClose: () => void;
}

export default function StateDrilldownModal({
  state,
  monthlyData,
  ytdData,
  viewMode,
  onToggleView,
  onClose,
}: StateDrilldownModalProps) {
  const chartRef = useRef<HTMLCanvasElement>(null);
  const chartInstance = useRef<Chart | null>(null);

  const activeData = viewMode === "monthly" ? monthlyData : ytdData;
  const stateRTOs = useMemo(
    () => activeData.filter((r) => r.state === state).sort((a, b) => b.totalMarket - a.totalMarket),
    [activeData, state]
  );

  const stateTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    BRANDS.forEach((b) => {
      totals[b] = stateRTOs.reduce((s, r) => s + r[b], 0);
    });
    totals.totalMarket = stateRTOs.reduce((s, r) => s + r.totalMarket, 0);
    totals.revoltShare = totals.totalMarket > 0 ? (totals.REVOLT / totals.totalMarket) * 100 : 0;
    return totals;
  }, [stateRTOs]);

  useEffect(() => {
    if (!chartRef.current || stateRTOs.length === 0) return;

    if (chartInstance.current) chartInstance.current.destroy();

    chartInstance.current = new Chart(chartRef.current, {
      type: "doughnut",
      data: {
        labels: BRANDS as unknown as string[],
        datasets: [
          {
            data: BRANDS.map((b) => stateTotals[b] || 0),
            backgroundColor: BRANDS.map((b) => BRAND_COLORS[b]),
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        cutout: "55%",
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const pct = stateTotals.totalMarket > 0 ? ((ctx.raw as number) / stateTotals.totalMarket * 100).toFixed(1) : "0";
                return `${ctx.label}: ${fmtN(ctx.raw as number)} (${pct}%)`;
              },
            },
          },
        },
      },
    });

    return () => {
      if (chartInstance.current) chartInstance.current.destroy();
    };
  }, [stateRTOs, stateTotals]);

  // Close on Escape
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [onClose]);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-end",
      }}
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: "absolute",
          inset: 0,
          background: "rgba(0,0,0,0.4)",
          backdropFilter: "blur(4px)",
        }}
      ></div>

      {/* Drawer */}
      <div
        style={{
          position: "relative",
          width: "min(600px, 90vw)",
          height: "100vh",
          background: "var(--surface-base)",
          overflowY: "auto",
          padding: "28px",
          boxShadow: "-8px 0 40px rgba(0,0,0,0.2)",
        }}
      >
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "24px" }}>
          <div>
            <h2 style={{ fontFamily: "Barlow Condensed, sans-serif", fontSize: "22px", fontWeight: 700, color: "var(--text)", letterSpacing: "1px" }}>
              {state}
            </h2>
            <p style={{ fontSize: "11px", color: "var(--muted)", fontFamily: "Space Mono, monospace" }}>
              {stateRTOs.length} RTOs · Total Market: {fmtN(stateTotals.totalMarket)}
            </p>
          </div>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <div style={{ display: "flex", gap: "4px" }}>
              <button
                onClick={() => onToggleView("monthly")}
                className="zone-pill"
                style={
                  viewMode === "monthly"
                    ? { background: "var(--coral)", color: "#fff", borderColor: "var(--coral)" }
                    : {}
                }
              >
                Monthly
              </button>
              <button
                onClick={() => onToggleView("ytd")}
                className="zone-pill"
                style={
                  viewMode === "ytd"
                    ? { background: "var(--coral)", color: "#fff", borderColor: "var(--coral)" }
                    : {}
                }
              >
                YTD
              </button>
            </div>
            <button
              onClick={onClose}
              style={{
                background: "var(--card)",
                border: "1px solid var(--border)",
                borderRadius: "50%",
                width: "32px",
                height: "32px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                color: "var(--muted)",
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Market Share Overview */}
        <div style={{ display: "flex", gap: "16px", marginBottom: "24px" }}>
          <div style={{ flex: "0 0 140px" }}>
            <canvas ref={chartRef}></canvas>
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "4px", justifyContent: "center" }}>
            {BRANDS.map((brand) => {
              const val = stateTotals[brand] || 0;
              const pct = stateTotals.totalMarket > 0 ? (val / stateTotals.totalMarket * 100).toFixed(1) : "0";
              return (
                <div key={brand} style={{ display: "flex", alignItems: "center", gap: "8px", padding: "3px 0" }}>
                  <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: BRAND_COLORS[brand], flexShrink: 0 }}></span>
                  <span style={{ flex: 1, fontSize: "11px", fontFamily: "Space Mono, monospace", color: brand === "REVOLT" ? "var(--coral)" : "var(--text)", fontWeight: brand === "REVOLT" ? 700 : 400 }}>
                    {brand}
                  </span>
                  <span style={{ fontSize: "11px", fontFamily: "Space Mono, monospace", fontWeight: 700 }}>{fmtN(val)}</span>
                  <span style={{ fontSize: "10px", fontFamily: "Space Mono, monospace", color: "var(--muted)", minWidth: "36px", textAlign: "right" }}>{pct}%</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* REVOLT Market Share Card */}
        <div
          style={{
            background: "var(--coral)" + "10",
            border: "1px solid var(--coral)" + "33",
            borderRadius: "12px",
            padding: "16px",
            marginBottom: "24px",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: "10px", color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: "1px" }}>
            REVOLT Market Share in {state}
          </div>
          <div style={{ fontSize: "32px", fontWeight: 700, color: "var(--coral)", fontFamily: "Barlow Condensed, sans-serif" }}>
            {stateTotals.revoltShare.toFixed(2)}%
          </div>
        </div>

        {/* RTO Table */}
        <div style={{ fontSize: "12px", color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "12px" }}>
          RTO-wise Breakdown
        </div>
        <div style={{ overflowX: "auto", borderRadius: "12px", border: "1px solid var(--border)" }}>
          <table className="data-table" style={{ minWidth: "500px" }}>
            <thead>
              <tr>
                <th>RTO</th>
                {BRANDS.map((b) => (
                  <th key={b} className="num">{b}</th>
                ))}
                <th className="num">Total</th>
                <th className="num">Share %</th>
              </tr>
            </thead>
            <tbody>
              {stateRTOs.map((row, idx) => {
                let maxBrand = "";
                let maxVal = 0;
                BRANDS.forEach((b) => {
                  if (row[b] > maxVal) {
                    maxVal = row[b];
                    maxBrand = b;
                  }
                });
                return (
                  <tr key={idx}>
                    <td style={{ fontSize: "11px" }}>{row.rto}</td>
                    {BRANDS.map((b) => (
                      <td
                        key={b}
                        className="num"
                        style={{
                          fontWeight: b === maxBrand && row[b] > 0 ? 700 : 400,
                          color: b === maxBrand && row[b] > 0 ? BRAND_COLORS[b] : undefined,
                        }}
                      >
                        {row[b]}
                      </td>
                    ))}
                    <td className="num" style={{ fontWeight: 700 }}>{row.totalMarket}</td>
                    <td className="num">
                      <span className={`kpi-pct ${row.revoltMarketShare >= 5 ? "good" : row.revoltMarketShare >= 2 ? "warn" : "bad"}`}>
                        {row.revoltMarketShare.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
