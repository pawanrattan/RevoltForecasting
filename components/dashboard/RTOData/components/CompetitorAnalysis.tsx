"use client";

import React, { useEffect, useRef } from "react";
import Chart from "chart.js/auto";
import {
  BRANDS,
  BRAND_COLORS,
  BrandTotal,
  ProcessedRTORecord,
  getCompetitorGap,
  getRevoltRanking,
  Brand,
} from "../utils/rtoTransformers";
import { ViewMode } from "../hooks/useRTOData";
import { fmtN } from "../../shared";

interface CompetitorAnalysisProps {
  brandTotals: BrandTotal[];
  monthlyData: ProcessedRTORecord[];
  ytdData: ProcessedRTORecord[];
  viewMode: ViewMode;
  onToggleView: (mode: ViewMode) => void;
  isLoading: boolean;
}

export default function CompetitorAnalysis({
  brandTotals,
  monthlyData,
  ytdData,
  viewMode,
  onToggleView,
  isLoading,
}: CompetitorAnalysisProps) {
  const donutRef = useRef<HTMLCanvasElement>(null);
  const donutInstance = useRef<Chart | null>(null);

  const activeData = viewMode === "monthly" ? monthlyData : ytdData;
  const competitorGap = getCompetitorGap(activeData);
  const revoltRanking = getRevoltRanking(activeData);
  const marketLeader = brandTotals.length > 0 ? brandTotals[0] : null;

  useEffect(() => {
    if (!donutRef.current || isLoading || brandTotals.length === 0) return;

    if (donutInstance.current) donutInstance.current.destroy();

    donutInstance.current = new Chart(donutRef.current, {
      type: "doughnut",
      data: {
        labels: brandTotals.map((b) => b.brand),
        datasets: [
          {
            data: brandTotals.map((b) => b.total),
            backgroundColor: brandTotals.map((b) => BRAND_COLORS[b.brand]),
            borderWidth: 0,
            hoverBorderWidth: 2,
            hoverBorderColor: "#fff",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        cutout: "60%",
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const total = brandTotals.reduce((s, b) => s + b.total, 0);
                const pct = total > 0 ? ((ctx.raw as number) / total * 100).toFixed(1) : "0";
                return `${ctx.label}: ${fmtN(ctx.raw as number)} (${pct}%)`;
              },
            },
          },
        },
      },
    });

    return () => {
      if (donutInstance.current) donutInstance.current.destroy();
    };
  }, [brandTotals, isLoading]);

  if (isLoading) {
    return (
      <div className="grid-2">
        <div className="skeleton skeleton-chart"></div>
        <div className="skeleton skeleton-chart"></div>
      </div>
    );
  }

  return (
    <div className="funnel-section">
      <div className="section-header">
        <div className="section-title">Competitor Analysis</div>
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
      </div>

      <div className="grid-2" style={{ marginBottom: 0 }}>
        {/* Donut Chart + Legend */}
        <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
          <div style={{ flex: "0 0 40%", maxWidth: "200px" }}>
            <canvas ref={donutRef}></canvas>
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "0" }}>
            {/* Table Header */}
            <div style={{ display: "flex", alignItems: "center", padding: "6px 8px", borderBottom: "1px solid var(--border)", marginBottom: "4px" }}>
              <span style={{ flex: 1, color: "#6B8E8C", fontFamily: "Space Mono, monospace", fontSize: "9px", textTransform: "uppercase", letterSpacing: "1px", fontWeight: 700 }}>Competitor</span>
              <span style={{ minWidth: "60px", textAlign: "right", color: "#6B8E8C", fontFamily: "Space Mono, monospace", fontSize: "9px", textTransform: "uppercase", letterSpacing: "1px", fontWeight: 700 }}>Units</span>
              <span style={{ minWidth: "50px", textAlign: "right", color: "#6B8E8C", fontFamily: "Space Mono, monospace", fontSize: "9px", textTransform: "uppercase", letterSpacing: "1px", fontWeight: 700 }}>%</span>
            </div>
            {brandTotals.map((b, idx) => (
              <div
                key={b.brand}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "4px 8px",
                  borderRadius: "6px",
                  background: b.brand === "REVOLT" ? "var(--coral)" + "10" : "transparent",
                }}
              >
                <span
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: BRAND_COLORS[b.brand as Brand],
                    flexShrink: 0,
                  }}
                ></span>
                <span
                  style={{
                    flex: 1,
                    fontSize: "11px",
                    fontFamily: "Space Mono, monospace",
                    color: b.brand === "REVOLT" ? "var(--coral)" : "var(--text)",
                    fontWeight: b.brand === "REVOLT" ? 700 : 400,
                  }}
                >
                  #{idx + 1} {b.brand}
                </span>
                <span
                  style={{
                    minWidth: "60px",
                    textAlign: "right",
                    fontSize: "11px",
                    fontFamily: "Space Mono, monospace",
                    fontWeight: 700,
                    color: "var(--text)",
                  }}
                >
                  {fmtN(b.total)}
                </span>
                <span
                  style={{
                    fontSize: "10px",
                    fontFamily: "Space Mono, monospace",
                    color: "var(--muted)",
                    minWidth: "50px",
                    textAlign: "right",
                  }}
                >
                  {b.percentage.toFixed(1)}%
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Gap Analysis */}
        <div>
          <div style={{ marginBottom: "16px" }}>
            <div style={{ display: "flex", gap: "16px", marginBottom: "12px" }}>
              <div
                style={{
                  background: "var(--card2)",
                  border: "1px solid var(--border)",
                  borderRadius: "10px",
                  padding: "12px 16px",
                  flex: 1,
                }}
              >
                <div style={{ fontSize: "10px", color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: "1px" }}>
                  REVOLT Ranking
                </div>
                <div style={{ fontSize: "24px", fontWeight: 700, color: "var(--coral)", fontFamily: "Barlow Condensed, sans-serif" }}>
                  #{revoltRanking}
                </div>
                <div style={{ fontSize: "10px", color: "var(--muted)" }}>of {BRANDS.length} brands</div>
              </div>
              <div
                style={{
                  background: "var(--card2)",
                  border: "1px solid var(--border)",
                  borderRadius: "10px",
                  padding: "12px 16px",
                  flex: 1,
                }}
              >
                <div style={{ fontSize: "10px", color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: "1px" }}>
                  Market Leader
                </div>
                <div style={{ fontSize: "16px", fontWeight: 700, color: marketLeader ? BRAND_COLORS[marketLeader.brand as Brand] : "var(--text)", fontFamily: "Barlow Condensed, sans-serif" }}>
                  {marketLeader?.brand || "N/A"}
                </div>
                <div style={{ fontSize: "10px", color: "var(--muted)" }}>{fmtN(marketLeader?.total || 0)} units</div>
              </div>
            </div>
          </div>

          <div style={{ fontSize: "11px", color: "var(--muted)", fontFamily: "Space Mono, monospace", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "8px" }}>
            Gap vs Competitors
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
            {competitorGap.map((g) => (
              <div
                key={g.brand}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "6px 10px",
                  borderRadius: "6px",
                  background: "var(--surface)",
                }}
              >
                <span
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: BRAND_COLORS[g.brand],
                  }}
                ></span>
                <span style={{ flex: 1, fontSize: "11px", fontFamily: "Space Mono, monospace" }}>
                  {g.brand}
                </span>
                <span
                  style={{
                    fontSize: "11px",
                    fontFamily: "Space Mono, monospace",
                    fontWeight: 700,
                    color: g.ahead ? "var(--success)" : "var(--coral)",
                  }}
                >
                  {g.ahead ? "+" : ""}{fmtN(g.gap)}
                </span>
                <span
                  className={`kpi-pct ${g.ahead ? "good" : "bad"}`}
                  style={{ fontSize: "9px" }}
                >
                  {g.ahead ? "AHEAD" : "BEHIND"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
