"use client";

import React, { useEffect, useRef } from "react";
import Chart from "chart.js/auto";
import { BRANDS, BRAND_COLORS, BrandTotal } from "../utils/rtoTransformers";
import { ViewMode } from "../hooks/useRTOData";
import { fmtN } from "../../shared";

interface BrandComparisonChartProps {
  brandTotals: BrandTotal[];
  viewMode: ViewMode;
  onToggleView: (mode: ViewMode) => void;
  isLoading: boolean;
}

export default function BrandComparisonChart({
  brandTotals,
  viewMode,
  onToggleView,
  isLoading,
}: BrandComparisonChartProps) {
  const chartRef = useRef<HTMLCanvasElement>(null);
  const chartInstance = useRef<Chart | null>(null);

  useEffect(() => {
    if (!chartRef.current || isLoading || brandTotals.length === 0) return;

    if (chartInstance.current) chartInstance.current.destroy();

    const labels = brandTotals.map((b) => b.brand);
    const data = brandTotals.map((b) => b.total);
    const colors = brandTotals.map((b) => BRAND_COLORS[b.brand]);

    chartInstance.current = new Chart(chartRef.current, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: viewMode === "monthly" ? "Monthly Registrations" : "YTD Registrations",
            data,
            backgroundColor: colors.map((c) => c + "55"),
            borderColor: colors,
            borderWidth: 2,
            borderRadius: 6,
            hoverBackgroundColor: colors.map((c) => c + "88"),
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${fmtN(ctx.raw as number)}`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: "#6B8E8C", font: { family: "Space Mono", size: 10 } },
            grid: { display: false },
          },
          y: {
            ticks: {
              color: "#6B8E8C",
              font: { family: "Space Mono", size: 10 },
              callback: (val) => fmtN(val as number),
            },
            grid: { color: "rgba(43,168,162,0.08)" },
          },
        },
      },
    });

    return () => {
      if (chartInstance.current) chartInstance.current.destroy();
    };
  }, [brandTotals, viewMode, isLoading]);

  if (isLoading) {
    return <div className="skeleton skeleton-chart"></div>;
  }

  return (
    <div className="chart-card">
      <div className="section-header">
        <div className="section-title">Brand Comparison</div>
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
      <canvas ref={chartRef}></canvas>
      {/* Legend */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginTop: "16px", justifyContent: "center" }}>
        {brandTotals.map((b) => (
          <div key={b.brand} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <span
              style={{
                width: "10px",
                height: "10px",
                borderRadius: "50%",
                background: BRAND_COLORS[b.brand],
              }}
            ></span>
            <span style={{ fontSize: "11px", fontFamily: "Space Mono, monospace", color: "var(--muted)" }}>
              {b.brand} ({fmtN(b.total)})
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
