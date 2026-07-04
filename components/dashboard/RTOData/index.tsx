"use client";

import React, { useState, useMemo } from "react";
import { useRTOData, ViewMode } from "./hooks/useRTOData";
import RTOSummaryCards from "./components/RTOSummaryCards";
import BrandComparisonChart from "./components/BrandComparisonChart";
import StateMarketShareChart from "./components/StateMarketShareChart";
import TopRTOTable from "./components/TopRTOTable";
import CompetitorAnalysis from "./components/CompetitorAnalysis";
import StateDrilldownModal from "./components/StateDrilldownModal";

interface RTODataTabProps {
  period: string;
}

/**
 * Returns the previous month in YYYY-MM format.
 * RTO data is typically available with a 1-month lag,
 * so we default to the previous month (e.g., if current is June, show May).
 */
function getCurrentMonth(): string {
  const now = new Date();
  // Go back 1 month
  now.setMonth(now.getMonth() - 1);
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function getMonthOptions(): { value: string; label: string }[] {
  const now = new Date();
  // RTO data available up to previous month only
  now.setMonth(now.getMonth() - 1);
  const maxYear = now.getFullYear();
  const maxMonth = now.getMonth(); // 0-indexed

  // Start from April 2024 (FY 2024-25 start) now that FY 2024-25 data is available
  const startYear = 2024;
  const startMonth = 3; // April (0-indexed)

  // Generate months from April 2025 to previous month (most recent first)
  const allMonths: { value: string; label: string }[] = [];
  let year = startYear;
  let month = startMonth;

  while (year < maxYear || (year === maxYear && month <= maxMonth)) {
    const d = new Date(year, month, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleString("default", { month: "long", year: "numeric" });
    allMonths.push({ value, label });

    month++;
    if (month > 11) {
      month = 0;
      year++;
    }
  }

  // Reverse so most recent month appears first in dropdown
  return allMonths.reverse();
}

export default function RTODataTab({ period }: RTODataTabProps) {
  const [selectedDate, setSelectedDate] = useState(getCurrentMonth());
  const [drilldownState, setDrilldownState] = useState<string | null>(null);

  const monthOptions = useMemo(() => getMonthOptions(), []);

  const {
    monthlyData,
    ytdData,
    isLoading,
    error,
    viewMode,
    setViewMode,
    activeData,
    brandTotals,
    stateAggregation,
    totalRevoltMonthly,
    totalRevoltYTD,
    totalMarketMonthly,
    totalMarketYTD,
    marketShare,
    topState,
    topRTO,
    highestCompetitor,
    revoltRanking,
  } = useRTOData(selectedDate);

  const handleStateClick = (state: string) => {
    setDrilldownState(state);
  };

  return (
    <div className="panel active">
      {/* Header */}
      <div className="section-header" style={{ marginBottom: "24px" }}>
        <div className="section-title">RTO Registration Data</div>
        <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
          <select
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="filter-select"
            style={{ fontSize: "12px" }}
          >
            {monthOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <div className="section-tag">{viewMode.toUpperCase()}</div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div
          style={{
            color: "var(--coral)",
            padding: "20px",
            background: "rgba(239, 108, 74, 0.1)",
            borderRadius: "12px",
            marginBottom: "24px",
            border: "1px solid rgba(239, 108, 74, 0.3)",
          }}
        >
          <strong>Error:</strong> {error}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && monthlyData.length === 0 && ytdData.length === 0 && (
        <div
          style={{
            color: "var(--muted)",
            padding: "60px",
            textAlign: "center",
            background: "var(--card)",
            borderRadius: "12px",
            border: "1px dashed var(--border)",
          }}
        >
          <div style={{ fontSize: "48px", marginBottom: "16px" }}>📊</div>
          No RTO registration data available for {selectedDate}.
        </div>
      )}

      {/* Main Content */}
      {(isLoading || monthlyData.length > 0 || ytdData.length > 0) && (
        <>
          {/* 1. Summary Cards */}
          <RTOSummaryCards
            totalRevoltMonthly={totalRevoltMonthly}
            totalRevoltYTD={totalRevoltYTD}
            totalMarketMonthly={totalMarketMonthly}
            totalMarketYTD={totalMarketYTD}
            marketShare={marketShare}
            topState={topState}
            topRTO={topRTO}
            highestCompetitor={highestCompetitor}
            isLoading={isLoading}
          />

          {/* 2. Brand Comparison + State Market Share */}
          <div className="grid-2" style={{ marginTop: "28px" }}>
            <BrandComparisonChart
              brandTotals={brandTotals}
              viewMode={viewMode}
              onToggleView={setViewMode}
              isLoading={isLoading}
            />
            <StateMarketShareChart
              stateAggregation={stateAggregation}
              viewMode={viewMode}
              onToggleView={setViewMode}
              isLoading={isLoading}
              onStateClick={handleStateClick}
            />
          </div>

          {/* 3. Competitor Analysis */}
          <div style={{ marginTop: "28px" }}>
            <CompetitorAnalysis
              brandTotals={brandTotals}
              monthlyData={monthlyData}
              ytdData={ytdData}
              viewMode={viewMode}
              onToggleView={setViewMode}
              isLoading={isLoading}
            />
          </div>

          {/* 4. RTO Performance Table */}
          <div style={{ marginTop: "28px" }}>
            <TopRTOTable
              data={activeData}
              viewMode={viewMode}
              onToggleView={setViewMode}
              isLoading={isLoading}
              onStateClick={handleStateClick}
            />
          </div>
        </>
      )}

      {/* 5. State Drilldown Modal */}
      {drilldownState && (
        <StateDrilldownModal
          state={drilldownState}
          monthlyData={monthlyData}
          ytdData={ytdData}
          viewMode={viewMode}
          onToggleView={setViewMode}
          onClose={() => setDrilldownState(null)}
        />
      )}
    </div>
  );
}
