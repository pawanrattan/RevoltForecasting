"use client";

import React, { useEffect, useRef, useState } from "react";
import Chart from "chart.js/auto";
import { StateAggregation, BRAND_COLORS } from "../utils/rtoTransformers";
import { ViewMode } from "../hooks/useRTOData";
import { fmtN } from "../../shared";

interface StateMarketShareChartProps {
  stateAggregation: StateAggregation[];
  viewMode: ViewMode;
  onToggleView: (mode: ViewMode) => void;
  isLoading: boolean;
  onStateClick?: (state: string) => void;
}

export default function StateMarketShareChart({
  stateAggregation,
  viewMode,
  onToggleView,
  isLoading,
  onStateClick,
}: StateMarketShareChartProps) {
  const chartRef = useRef<HTMLCanvasElement>(null);
  const chartInstance = useRef<Chart | null>(null);
  const [topN, setTopN] = useState(10);

  useEffect(() => {
    if (!chartRef.current || isLoading || stateAggregation.length === 0) return;

    if (chartInstance.current) chartInstance.current.destroy();

    const topStates = stateAggregation.slice(0, topN);
    const labels = topStates.map((s) => s.state);

    chartInstance.current = new Chart(chartRef.current, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "REVOLT",
            data: topStates.map((s) => s.REVOLT),
            backgroundColor: BRAND_COLORS.REVOLT + "88",
            borderColor: BRAND_COLORS.REVOLT,
            borderWidth: 1.5,
            borderRadius: 4,
          },
          {
            label: "Competitors",
            data: topStates.map((s) => s.totalMarket - s.REVOLT),
            backgroundColor: "rgba(43,168,162,0.2)",
            borderColor: "#2BA8A2",
            borderWidth: 1.5,
            borderRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        indexAxis: "y",
        onClick: (_event, elements) => {
          if (elements.length > 0 && onStateClick) {
            const idx = elements[0].index;
            onStateClick(topStates[idx].state);
          }
        },
        plugins: {
          legend: {
            labels: { color: "#6B8E8C", font: { family: "Space Mono", size: 10 } },
          },
          tooltip: {
            callbacks: {
              afterLabel: (ctx) => {
                const state = topStates[ctx.dataIndex];
                return `Market Share: ${state.revoltMarketShare.toFixed(2)}%`;
              },
            },
          },
        },
        scales: {
          x: {
            stacked: true,
            ticks: {
              color: "#6B8E8C",
              font: { family: "Space Mono", size: 10 },
              callback: (val) => fmtN(val as number),
            },
            grid: { color: "rgba(43,168,162,0.08)" },
          },
          y: {
            stacked: true,
            ticks: { color: "#6B8E8C", font: { family: "Space Mono", size: 10 } },
            grid: { display: false },
          },
        },
      },
    });

    return () => {
      if (chartInstance.current) chartInstance.current.destroy();
    };
  }, [stateAggregation, viewMode, isLoading, topN, onStateClick]);

  if (isLoading) {
    return <div className="skeleton skeleton-chart"></div>;
  }

  return (
    <div className="chart-card">
      <div className="section-header">
        <div className="section-title">State-wise Market Share</div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          <select
            value={topN}
            onChange={(e) => setTopN(Number(e.target.value))}
            className="filter-select"
            style={{ fontSize: "11px", padding: "5px 28px 5px 10px" }}
          >
            <option value={5}>Top 5</option>
            <option value={10}>Top 10</option>
            <option value={15}>Top 15</option>
            <option value={20}>Top 20</option>
          </select>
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
      </div>
      <div style={{ minHeight: `${topN * 32 + 60}px` }}>
        <canvas ref={chartRef}></canvas>
      </div>
      <p style={{ fontSize: "10px", color: "var(--muted)", fontFamily: "Space Mono, monospace", marginTop: "8px", textAlign: "center" }}>
        Click on a state bar to view RTO-level details
      </p>
    </div>
  );
}
