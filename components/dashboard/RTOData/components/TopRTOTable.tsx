"use client";

import React, { useState, useMemo } from "react";
import { ProcessedRTORecord, BRANDS, BRAND_COLORS, exportToCSV } from "../utils/rtoTransformers";
import { ViewMode } from "../hooks/useRTOData";
import { fmtN } from "../../shared";
import { ArrowUp, ArrowDown, ArrowUpDown, Download, Search } from "lucide-react";

interface TopRTOTableProps {
  data: ProcessedRTORecord[];
  viewMode: ViewMode;
  onToggleView: (mode: ViewMode) => void;
  isLoading: boolean;
  onStateClick?: (state: string) => void;
}

type SortConfig = { key: string; direction: "asc" | "desc" } | null;

const PAGE_SIZE = 20;

export default function TopRTOTable({
  data,
  viewMode,
  onToggleView,
  isLoading,
  onStateClick,
}: TopRTOTableProps) {
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: "totalMarket", direction: "desc" });
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const filteredData = useMemo(() => {
    if (!searchQuery.trim()) return data;
    const q = searchQuery.toLowerCase();
    return data.filter(
      (row) =>
        row.state.toLowerCase().includes(q) || row.rto.toLowerCase().includes(q)
    );
  }, [data, searchQuery]);

  const sortedData = useMemo(() => {
    if (!sortConfig) return filteredData;
    return [...filteredData].sort((a, b) => {
      const valA = (a as any)[sortConfig.key];
      const valB = (b as any)[sortConfig.key];
      if (typeof valA === "number" && typeof valB === "number") {
        return sortConfig.direction === "asc" ? valA - valB : valB - valA;
      }
      const strA = String(valA || "").toLowerCase();
      const strB = String(valB || "").toLowerCase();
      if (strA < strB) return sortConfig.direction === "asc" ? -1 : 1;
      if (strA > strB) return sortConfig.direction === "asc" ? 1 : -1;
      return 0;
    });
  }, [filteredData, sortConfig]);

  const totalPages = Math.ceil(sortedData.length / PAGE_SIZE);
  const paginatedData = sortedData.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const requestSort = (key: string) => {
    let direction: "asc" | "desc" = "desc";
    if (sortConfig && sortConfig.key === key && sortConfig.direction === "desc") {
      direction = "asc";
    }
    setSortConfig({ key, direction });
    setCurrentPage(1);
  };

  const handleExport = () => {
    exportToCSV(sortedData, `rto-data-${viewMode}-export`);
  };

  const getHighestBrand = (row: ProcessedRTORecord): string => {
    let max = 0;
    let maxBrand = "";
    BRANDS.forEach((b) => {
      if (row[b] > max) {
        max = row[b];
        maxBrand = b;
      }
    });
    return maxBrand;
  };

  if (isLoading) {
    return <div className="skeleton skeleton-table" style={{ height: "400px" }}></div>;
  }

  const columns = [
    { key: "state", label: "State", numeric: false },
    { key: "rto", label: "RTO", numeric: false },
    ...BRANDS.map((b) => ({ key: b, label: b, numeric: true })),
    { key: "totalMarket", label: "Total Market", numeric: true },
    { key: "revoltMarketShare", label: "Market Share %", numeric: true },
  ];

  return (
    <div className="table-card">
      <div className="table-header">
        <div className="section-title">RTO Performance Table</div>
        <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
          {/* Search */}
          <div style={{ position: "relative" }}>
            <Search
              size={14}
              style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }}
            />
            <input
              type="text"
              placeholder="Search State or RTO..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              style={{
                background: "var(--surface)",
                border: "1px solid var(--border)",
                borderRadius: "6px",
                padding: "7px 12px 7px 30px",
                fontSize: "12px",
                color: "var(--text)",
                fontFamily: "Barlow, sans-serif",
                outline: "none",
                width: "200px",
              }}
            />
          </div>
          {/* View Toggle */}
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
          {/* Export */}
          <button
            onClick={handleExport}
            className="zone-pill"
            style={{ display: "flex", alignItems: "center", gap: "4px" }}
          >
            <Download size={12} /> CSV
          </button>
        </div>
      </div>

      <div style={{ overflowX: "auto", overflowY: "auto", maxHeight: "500px" }}>
        <table className="data-table" style={{ minWidth: "1200px" }}>
          <thead style={{ position: "sticky", top: 0, zIndex: 10 }}>
            <tr>
              <th style={{ padding: "10px 16px" }}>#</th>
              {columns.map((col) => {
                const isSorted = sortConfig?.key === col.key;
                return (
                  <th
                    key={col.key}
                    className={col.numeric ? "num" : ""}
                    onClick={() => requestSort(col.key)}
                    style={{ cursor: "pointer", color: isSorted ? "var(--text)" : undefined }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "4px",
                        justifyContent: col.numeric ? "flex-end" : "flex-start",
                      }}
                    >
                      {col.label}
                      {isSorted ? (
                        sortConfig.direction === "asc" ? (
                          <ArrowUp size={10} />
                        ) : (
                          <ArrowDown size={10} />
                        )
                      ) : (
                        <ArrowUpDown size={10} opacity={0.3} />
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {paginatedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 1} style={{ textAlign: "center", padding: "40px", color: "var(--muted)" }}>
                  No data found
                </td>
              </tr>
            ) : (
              paginatedData.map((row, idx) => {
                const highestBrand = getHighestBrand(row);
                const globalIdx = (currentPage - 1) * PAGE_SIZE + idx;
                return (
                  <tr key={`${row.state}-${row.rto}-${idx}`}>
                    <td>
                      <span
                        className={`rank ${globalIdx === 0 ? "rank-1" : globalIdx === 1 ? "rank-2" : globalIdx === 2 ? "rank-3" : "rank-n"}`}
                      >
                        {globalIdx + 1}
                      </span>
                    </td>
                    <td
                      style={{ cursor: "pointer", color: "var(--primary)" }}
                      onClick={() => onStateClick?.(row.state)}
                    >
                      {row.state}
                    </td>
                    <td>{row.rto}</td>
                    {BRANDS.map((brand) => (
                      <td
                        key={brand}
                        className="num"
                        style={{
                          fontWeight: brand === highestBrand && row[brand] > 0 ? 700 : 400,
                          color: brand === highestBrand && row[brand] > 0 ? BRAND_COLORS[brand] : undefined,
                          background:
                            brand === highestBrand && row[brand] > 0
                              ? BRAND_COLORS[brand] + "10"
                              : undefined,
                        }}
                      >
                        {fmtN(row[brand])}
                      </td>
                    ))}
                    <td className="num" style={{ fontWeight: 700 }}>
                      {fmtN(row.totalMarket)}
                    </td>
                    <td className="num">
                      <span
                        className={`kpi-pct ${row.revoltMarketShare >= 5 ? "good" : row.revoltMarketShare >= 2 ? "warn" : "bad"}`}
                      >
                        {row.revoltMarketShare.toFixed(2)}%
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "12px 24px",
            borderTop: "1px solid var(--border)",
          }}
        >
          <span style={{ fontSize: "11px", color: "var(--muted)", fontFamily: "Space Mono, monospace" }}>
            Showing {(currentPage - 1) * PAGE_SIZE + 1}-{Math.min(currentPage * PAGE_SIZE, sortedData.length)} of{" "}
            {sortedData.length}
          </span>
          <div style={{ display: "flex", gap: "4px" }}>
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="zone-pill"
              style={{ opacity: currentPage === 1 ? 0.4 : 1 }}
            >
              Prev
            </button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let page: number;
              if (totalPages <= 5) {
                page = i + 1;
              } else if (currentPage <= 3) {
                page = i + 1;
              } else if (currentPage >= totalPages - 2) {
                page = totalPages - 4 + i;
              } else {
                page = currentPage - 2 + i;
              }
              return (
                <button
                  key={page}
                  onClick={() => setCurrentPage(page)}
                  className="zone-pill"
                  style={
                    page === currentPage
                      ? { background: "var(--coral)", color: "#fff", borderColor: "var(--coral)" }
                      : {}
                  }
                >
                  {page}
                </button>
              );
            })}
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="zone-pill"
              style={{ opacity: currentPage === totalPages ? 0.4 : 1 }}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
