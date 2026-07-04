"use client";

import React from "react";
import { fmtN } from "../../shared";

interface RTOSummaryCardsProps {
  totalRevoltMonthly: number;
  totalRevoltYTD: number;
  totalMarketMonthly: number;
  totalMarketYTD: number;
  marketShare: number;
  topState: string;
  topRTO: string;
  highestCompetitor: string;
  isLoading: boolean;
}

export default function RTOSummaryCards({
  totalRevoltMonthly,
  totalRevoltYTD,
  totalMarketMonthly,
  totalMarketYTD,
  marketShare,
  topState,
  topRTO,
  highestCompetitor,
  isLoading,
}: RTOSummaryCardsProps) {
  if (isLoading) {
    return (
      <div className="kpi-row" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
        {Array(8)
          .fill(0)
          .map((_, i) => (
            <div key={i} className="skeleton skeleton-kpi"></div>
          ))}
      </div>
    );
  }

  const cards = [
    {
      label: "REVOLT Monthly",
      value: fmtN(totalRevoltMonthly),
      sub: "Current Month Registrations",
      color: "var(--coral)",
    },
    {
      label: "REVOLT YTD",
      value: fmtN(totalRevoltYTD),
      sub: "Year-to-Date Registrations",
      color: "var(--coral-dark)",
    },
    {
      label: "Market Monthly",
      value: fmtN(totalMarketMonthly),
      sub: "Total Market (Monthly)",
      color: "var(--primary)",
    },
    {
      label: "Market YTD",
      value: fmtN(totalMarketYTD),
      sub: "Total Market (YTD)",
      color: "var(--primary-light)",
    },
    {
      label: "Market Share",
      value: `${marketShare.toFixed(2)}%`,
      sub: "REVOLT vs Total Market",
      color: "var(--accent)",
    },
    {
      label: "Top State",
      value: topState,
      sub: "Highest REVOLT Registrations",
      color: "var(--success)",
      isText: true,
    },
    {
      label: "Top RTO",
      value: topRTO,
      sub: "Best Performing RTO",
      color: "var(--sky-blue)",
      isText: true,
    },
    {
      label: "Top Competitor",
      value: highestCompetitor,
      sub: "Highest Market Volume",
      color: "var(--muted)",
      isText: true,
    },
  ];

  return (
    <div className="kpi-row" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
      {cards.map((card, idx) => (
        <div
          key={idx}
          className="kpi-card"
          style={{ "--accent-color": card.color } as any}
        >
          <div className="kpi-label">{card.label}</div>
          <div
            className="kpi-value"
            style={{
              fontSize: card.isText ? "16px" : "32px",
              color: card.color,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
            title={card.value}
          >
            {card.value}
          </div>
          <div className="kpi-sub">{card.sub}</div>
        </div>
      ))}
    </div>
  );
}
