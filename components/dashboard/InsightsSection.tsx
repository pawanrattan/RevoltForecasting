import React from "react";

const INSIGHTS_TITLES: Record<string, string> = {
  funnelLeakageIdentification: "Funnel Leakage Identification",
  conversionRateBenchmarking: "Conversion Rate Benchmarking",
  predictiveSalesForecasting: "Predictive Sales Forecasting",
  leadToRetailEfficiencyScore: "Lead-to-Retail Efficiency Score",
  modelMixPopularityAnalysis: "Model Mix Popularity Analysis",
  asmZonePerformanceRanking: "ASM Zone Performance Ranking",
  openLeadRevenueOpportunity: "Open Lead Revenue Opportunity",
  trendAnomalyDetection: "Trend Anomaly Detection",
  lostLeadAnalysis: "Lost Lead Analysis",
  testRideImpactAnalysis: "Test Ride Impact Analysis",
  resourceAllocationRecommendations: "Resource Allocation Recommendations",
  dataHygieneAlerts: "Data Hygiene Alerts",
  whatIfSensitivityAnalysis: "What-If Sensitivity Analysis",
  customerIntentScoring: "Customer Intent Scoring",
  seasonalityInsights: "Seasonality Insights",
  topPerformingZHManager: "Top Performing ZH Manager",
  bottomPerformingZHManager: "Bottom Performing ZH Manager",
  bestPerformingRegionManager: "Best Performing Region Manager",
  worstPerformingRegionBottleneck: "Worst Performing Region Bottleneck",
  managerRegionSynergy: "Manager Region Synergy",
  testRideExecutionEfficiency: "Test Ride Execution Efficiency",
  leadAttendanceVelocityDiscipline: "Lead Attendance Velocity Discipline",
  bookingToRetailDropOffRisk: "Booking to Retail Drop-Off Risk",
  highVolumeVsHighConversion: "High Volume vs High Conversion",
  modelPreferenceByManagerRegion: "Model Preference by Manager & Region",
};

const formatInsightKey = (k: string) => k.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());

interface InsightsSectionProps {
  insightsData: any;
  isInsightsLoading: boolean;
  period: string;
}

export const InsightsSection: React.FC<InsightsSectionProps> = ({ insightsData, isInsightsLoading, period }) => {
  if (!insightsData) {
    if (isInsightsLoading) return <div className="skeleton skeleton-table" style={{ marginTop: '32px' }}></div>;
    return null;
  }

  let insightObj: Record<string, any> | null = null;
  try {
    console.log("[InsightsSection] period:", period, "| has weekly_analysis:", !!insightsData.weekly_analysis, "| type:", typeof insightsData.weekly_analysis);
    if (period === "Yesterday" && insightsData.daily_analysis) insightObj = JSON.parse(insightsData.daily_analysis);
    else if (period === "Pulse Week" && insightsData.weekly_analysis) insightObj = JSON.parse(insightsData.weekly_analysis);
    else if (period === "Current Month" && insightsData.monthly_analysis) insightObj = JSON.parse(insightsData.monthly_analysis);
    else if (period === "Last Month" && insightsData.last_month_analysis) insightObj = JSON.parse(insightsData.last_month_analysis);
    // else if (period === "6 Months" && insightsData.six_month_analysis) insightObj = JSON.parse(insightsData.six_month_analysis);
    else if (period === "Current Financial Year" && insightsData.ytd_analysis) insightObj = JSON.parse(insightsData.ytd_analysis);
    else if (period === "Last Financial Year" && insightsData.past_ytd_analysis) insightObj = JSON.parse(insightsData.past_ytd_analysis);
    console.log("[InsightsSection] insightObj result:", insightObj ? Object.keys(insightObj).length + " keys" : "null");
  } catch (e) {
    console.error("Error parsing insights JSON", e);
  }

  if (!insightObj) {
    if (isInsightsLoading) return <div className="skeleton skeleton-table" style={{ marginTop: '32px' }}></div>;
    return null;
  }

  return (
    <div className="insights-section" style={{ marginTop: '32px' }}>
      <div className="section-header">
        <div className="section-title">AI Driven Insights</div>
        <div className="section-tag">{period.toUpperCase()}</div>
      </div>
      <div className="grid-3">
        {Object.entries(insightObj).map(([key, item]: [string, any]) => {
          const score = typeof item === 'object' && item !== null ? item.score || 0 : 0;
          const text = typeof item === 'object' && item !== null ? item.insight || "" : item;
          
          let colorVar = 'var(--blue)';
          let scoreLabel = 'Neutral';

          if (score >= 9) {
            colorVar = 'var(--green)';
            scoreLabel = 'Excellent';
          } else if (score >= 7) {
            colorVar = 'var(--blue)';
            scoreLabel = 'Performing Well';
          } else if (score >= 5) {
            colorVar = 'var(--amber)';
            scoreLabel = 'Needs Review';
          } else if (score >= 3) {
            colorVar = 'var(--accent)';
            scoreLabel = 'Critical';
          } else if (score > 0) {
            colorVar = 'var(--red)';
            scoreLabel = 'Very Critical';
          } else {
            colorVar = 'var(--muted)';
            scoreLabel = 'N/A';
          }

          const title = INSIGHTS_TITLES[key] || formatInsightKey(key);
          return (
            <div 
              key={key} 
              className="kpi-card" 
              style={{
                "--accent-color": colorVar, 
                border: `1px solid color-mix(in srgb, ${colorVar} 30%, transparent)`,
                backgroundColor: `color-mix(in srgb, ${colorVar} 5%, var(--card))`
              } as any}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px', gap: '8px' }}>
                <div className="kpi-label" style={{ fontSize: '13px', color: 'var(--text)', fontWeight: 600, margin: 0, lineHeight: 1.2 }}>
                  {title}
                </div>
                {score > 0 && (
                  <div style={{
                    fontSize: '10px', 
                    padding: '3px 8px', 
                    borderRadius: '12px', 
                    backgroundColor: `color-mix(in srgb, ${colorVar} 15%, transparent)`, 
                    color: colorVar,
                    fontWeight: 700,
                    fontFamily: 'Space Mono, monospace',
                    whiteSpace: 'nowrap',
                    border: `1px solid color-mix(in srgb, ${colorVar} 30%, transparent)`
                  }}>
                    {score}/10 - {scoreLabel}
                  </div>
                )}
              </div>
              <div className="kpi-sub" style={{ fontSize: '12px', color: 'var(--muted)', lineHeight: '1.6', marginTop: 0 }}>
                {text}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
