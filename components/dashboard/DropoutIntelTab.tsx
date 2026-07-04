"use client";

import React, { useEffect, useState, useRef } from "react";
import Chart from "chart.js/auto";
import { getReferenceDate } from '@/lib/constant';
import apiClient from "@/lib/apiClient";
import { useDashboardStore } from "@/store/dashboardStore";
import { fmtN, pctN, chartDefaults, parseLeadData, fetchPeriodData, aggregateResults } from "./shared";
import { InsightsSection } from "./InsightsSection";

export default function DropoutIntelTab({ period }: { period: string }) {
  const [isDropoutLoading, setIsDropoutLoading] = useState(true);
  const [isInsightsLoading, setIsInsightsLoading] = useState(true);

  const [dropoutReasons, setDropoutReasons] = useState<any[]>([]);
  const [leadStatusData, setLeadStatusData] = useState<any[]>([]);
  const [dropoutTrend, setDropoutTrend] = useState<any[]>([]);
  const [overviewData, setOverviewData] = useState({ totalLeads: 0, attended: 0 });
  const [insightsData, setInsightsData] = useState<any>(null);

  const dropoutZoneChartRef = useRef<HTMLCanvasElement>(null);
  const dropoutZoneChartInstance = useRef<Chart | null>(null);
  const activityChartRef = useRef<HTMLCanvasElement>(null);
  const activityChartInstance = useRef<Chart | null>(null);
  const lostWonChartRef = useRef<HTMLCanvasElement>(null);
  const lostWonChartInstance = useRef<Chart | null>(null);

  const { cache, setCache } = useDashboardStore();

  useEffect(() => {
    let active = true;

    const fetchData = async () => {
      const cacheKey = `${period}_DropoutIntel`;
      const overviewCacheKey = `${period}_Overview`;

      if (cache[cacheKey] && cache[overviewCacheKey]) {
        setDropoutReasons(cache[cacheKey].dropoutReasons);
        setLeadStatusData(cache[cacheKey].leadStatusData);
        setDropoutTrend(cache[cacheKey].dropoutTrend);
        setOverviewData(cache[overviewCacheKey].data);
        setIsDropoutLoading(false);
        return;
      }

      setIsDropoutLoading(true);

      try {
        let finalOverviewData = { totalLeads: 0, attended: 0 };
        if (cache[overviewCacheKey]) {
          finalOverviewData = cache[overviewCacheKey].data;
        } else {
          try {
            const overallResp = await fetchPeriodData(period, '/api/leads/overallLeadData');
            overallResp.trendData.forEach(t => {
               const p = parseLeadData(t.data);
               finalOverviewData.totalLeads += p.totalLeads;
               finalOverviewData.attended += p.attended;
            });
            setCache(overviewCacheKey, { data: finalOverviewData });
          } catch(e) { console.error("Could not fetch overview data for dropout intel KPIs", e); }
        }

        const [dropoutResp, statusResp] = await Promise.all([
          fetchPeriodData(period, '/api/leads/funnel/dropoutreasonwiseData'),
          fetchPeriodData(period, '/api/leads/funnel/leadstatuswiseData')
        ]);

        const trend = dropoutResp.trendData.map((t, idx) => ({
          label: t.label,
          dropout: Array.isArray(t.data) ? t.data : [],
          status: Array.isArray(statusResp.trendData[idx]?.data) ? statusResp.trendData[idx].data : []
        }));

        let reasonsList = aggregateResults(dropoutResp.trendData, 'dropout_reason', ['count']);
        
        reasonsList = reasonsList.sort((a: any, b: any) => (b.count || 0) - (a.count || 0));

        const dataStatus = statusResp.trendData.flatMap(t => Array.isArray(t.data) ? t.data : []);

        if (active) {
          setOverviewData(finalOverviewData);
          setDropoutReasons(reasonsList);
          setLeadStatusData(dataStatus);
          setDropoutTrend(trend);

          setCache(cacheKey, {
            dropoutReasons: reasonsList,
            leadStatusData: dataStatus,
            dropoutTrend: trend
          });
          setIsDropoutLoading(false);
        }

      } catch (err) {
        console.error("Error fetching dropout intel data", err);
        if (active) setIsDropoutLoading(false);
      }
    };

    fetchData();
    return () => { active = false; };
  }, [period]);

  useEffect(() => {
    let active = true;
    const fetchInsights = async () => {
      const insightsKey = `insights_5_${getReferenceDate()}`;
      if (cache[insightsKey]) {
        setInsightsData(cache[insightsKey]);
        setIsInsightsLoading(false);
        return;
      }

      setIsInsightsLoading(true);
      try {
        const iRes = await apiClient.get(`/api/leads/insights?analysis_date=${getReferenceDate()}&page_no=5`);
        if (active && iRes.data) {
          const insData = iRes.data;
          setInsightsData(insData);
          setCache(insightsKey, insData);
        }
      } catch (err) {
        console.error("Error fetching insights for Dropout Intel", err);
      } finally {
        if (active) setIsInsightsLoading(false);
      }
    };

    fetchInsights();
    return () => { active = false; };
  }, [period]);

  useEffect(() => {
    // 1. Dropout by Zone (Bar Chart)
    if (dropoutZoneChartRef.current && leadStatusData.length > 0) {
      if (dropoutZoneChartInstance.current) dropoutZoneChartInstance.current.destroy();

      const managers: Record<string, { lost: number, won: number }> = {};
      leadStatusData.forEach(d => {
        const mgr = d.zhmanager || 'Unassigned';
        if (!managers[mgr]) managers[mgr] = { lost: 0, won: 0 };
        const status = d.status?.toLowerCase();
        const count = Number(d['count(*)']) || 0;
        if (status === 'lost') managers[mgr].lost += count;
        else if (status === 'won') managers[mgr].won += count;
      });

      const labels = Object.keys(managers);

      dropoutZoneChartInstance.current = new Chart(dropoutZoneChartRef.current, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: 'Lost',
              data: labels.map(l => managers[l].lost),
              backgroundColor: 'rgba(77,158,255,0.15)',
              borderColor: '#4D9EFF',
              borderWidth: 1.5,
              borderRadius: 4
            },
            {
              label: 'Won',
              data: labels.map(l => managers[l].won),
              backgroundColor: 'rgba(0,229,160,0.15)',
              borderColor: '#00E5A0',
              borderWidth: 1.5,
              borderRadius: 4
            }
          ]
        },
        options: {
          ...chartDefaults,
          plugins: {
            legend: {
              display: true,
              position: 'top',
              labels: { color: '#888899', font: { family: 'Space Mono', size: 10 } }
            }
          },
          scales: {
            ...chartDefaults.scales,
            y: {
              ...(chartDefaults.scales?.y || {}),
              beginAtZero: true,
              grid: { color: 'rgba(255,255,255,0.05)' }
            }
          }
        } as any
      });
    }

    // 2. Last Activity Outcome (Doughnut Chart)
    if (activityChartRef.current && leadStatusData.length > 0) {
      if (activityChartInstance.current) activityChartInstance.current.destroy();

      const statusCounts: Record<string, number> = {};
      leadStatusData.forEach(d => {
        const s = d.status || 'Unknown';
        statusCounts[s] = (statusCounts[s] || 0) + (Number(d['count(*)']) || 0);
      });

      const labels = Object.keys(statusCounts);
      activityChartInstance.current = new Chart(activityChartRef.current, {
        type: 'doughnut',
        data: {
          labels,
          datasets: [{
            data: Object.values(statusCounts),
            backgroundColor: labels.map(l => {
              const lower = l.toLowerCase();
              if (lower.includes('lost')) return 'rgba(232,0,29,0.2)';
              if (lower.includes('won')) return 'rgba(0,229,160,0.2)';
              if (lower.includes('open') || lower.includes('pending')) return 'rgba(255,181,71,0.2)';
              return 'rgba(136,136,153,0.2)';
            }),
            borderColor: labels.map(l => {
              const lower = l.toLowerCase();
              if (lower.includes('lost')) return '#E8001D';
              if (lower.includes('won')) return '#00E5A0';
              if (lower.includes('open') || lower.includes('pending')) return '#FFB547';
              return '#888899';
            }),
            borderWidth: 1.5,
            hoverOffset: 12
          }]
        },
        options: {
          ...chartDefaults,
          cutout: '70%',
          plugins: {
            legend: {
              position: 'right' as const,
              labels: { 
                color: '#CCC', 
                font: { family: 'Barlow', size: 10, weight: 600 }, 
                padding: 12,
                usePointStyle: true,
                pointStyle: 'circle'
              }
            }
          }
        } as any
      });
    }

    // 3. Lost vs Won Monthly Trend (Line Chart)
    if (lostWonChartRef.current && dropoutTrend.length > 0) {
      if (lostWonChartInstance.current) lostWonChartInstance.current.destroy();

      const trendData = dropoutTrend.map(t => {
        const counts = { lost: 0, open: 0, won: 0 };
        t.status.forEach((d: any) => {
          const s = d.status?.toLowerCase();
          const count = Number(d['count(*)']) || 0;
          if (s === 'lost') counts.lost += count;
          else if (s === 'open' || s === 'pending') counts.open += count;
          else if (s === 'won') counts.won += count;
        });
        return counts;
      });

      lostWonChartInstance.current = new Chart(lostWonChartRef.current, {
        type: 'line',
        data: {
          labels: dropoutTrend.map(t => t.label),
          datasets: [
            { 
              label: 'Lost', 
              data: trendData.map(d => d.lost), 
              borderColor: '#E8001D', 
              backgroundColor: 'rgba(232,0,29,0.06)', 
              tension: 0.4, 
              fill: true,
              pointRadius: 3,
              pointBackgroundColor: '#E8001D'
            },
            { 
              label: 'Open', 
              data: trendData.map(d => d.open), 
              borderColor: '#FFB547', 
              backgroundColor: 'rgba(255,181,71,0.06)', 
              tension: 0.4, 
              fill: true,
              pointRadius: 3,
              pointBackgroundColor: '#FFB547'
            },
            { 
              label: 'Won', 
              data: trendData.map(d => d.won), 
              borderColor: '#00E5A0', 
              backgroundColor: 'rgba(0,229,160,0.08)', 
              tension: 0.4, 
              fill: true,
              pointRadius: 3,
              pointBackgroundColor: '#00E5A0'
            }
          ]
        },
        options: {
          ...chartDefaults,
          plugins: {
            legend: {
              display: true,
              position: 'top',
              labels: { color: '#888899', font: { family: 'Space Mono', size: 10 } }
            }
          },
          scales: {
            ...chartDefaults.scales,
            y: {
              ...(chartDefaults.scales?.y || {}),
              grid: { color: 'rgba(255,255,255,0.04)' }
            }
          }
        } as any
      });
    }

  }, [leadStatusData, dropoutTrend]);

  return (
    <div className="panel active" id="tab-dropout">
      <div className="kpi-row">
        {isDropoutLoading ? (
          Array(4).fill(0).map((_, i) => <div key={i} className="skeleton skeleton-kpi"></div>)
        ) : (
          <>
            <div className="kpi-card" style={{"--accent-color": "var(--red)", border: '1px solid rgba(232,0,29,0.3)'} as any}>
              <div className="kpi-label">TOTAL LOST</div>
              <div className="kpi-value">{fmtN(leadStatusData.filter(d => d.status?.toLowerCase() === 'lost').reduce((acc, d) => acc + (Number(d['count(*)']) || 0), 0))}</div>
              <div className="kpi-sub"><span className="kpi-pct bad">{pctN(leadStatusData.filter(d => d.status?.toLowerCase() === 'lost').reduce((acc, d) => acc + (Number(d['count(*)']) || 0), 0), overviewData.totalLeads)}%</span> of total leads</div>
            </div>
            <div className="kpi-card" style={{"--accent-color": "var(--amber)", border: '1px solid rgba(255,181,71,0.3)'} as any}>
              <div className="kpi-label">OPEN / PENDING</div>
              <div className="kpi-value">{fmtN(leadStatusData.filter(d => d.status?.toLowerCase() === 'open').reduce((acc, d) => acc + (Number(d['count(*)']) || 0), 0))}</div>
              <div className="kpi-sub"><span className="kpi-pct warn">{pctN(leadStatusData.filter(d => d.status?.toLowerCase() === 'open').reduce((acc, d) => acc + (Number(d['count(*)']) || 0), 0), overviewData.totalLeads)}%</span> of total leads</div>
            </div>
            <div className="kpi-card" style={{"--accent-color": "var(--green)", border: '1px solid rgba(0,229,160,0.3)'} as any}>
              <div className="kpi-label">WON</div>
              <div className="kpi-value">{fmtN(leadStatusData.filter(d => d.status?.toLowerCase() === 'won').reduce((acc, d) => acc + (Number(d['count(*)']) || 0), 0))}</div>
              <div className="kpi-sub"><span className="kpi-pct good">{pctN(leadStatusData.filter(d => d.status?.toLowerCase() === 'won').reduce((acc, d) => acc + (Number(d['count(*)']) || 0), 0), overviewData.totalLeads)}%</span> win rate</div>
            </div>
            <div className="kpi-card" style={{"--accent-color": "var(--purple)", border: '1px solid rgba(155,111,255,0.3)'} as any}>
              <div className="kpi-label">NOT CONTACTED</div>
              <div className="kpi-value">{fmtN(overviewData.totalLeads - overviewData.attended)}</div>
              <div className="kpi-sub"><span className="kpi-pct bad">{pctN(overviewData.totalLeads - overviewData.attended, overviewData.totalLeads)}%</span> unattended</div>
            </div>
          </>
        )}
      </div>

      <div className="grid-2">
        {isDropoutLoading ? (
          <div className="skeleton skeleton-table"></div>
        ) : (
          <div className="chart-card" style={{ display: 'flex', flexDirection: 'column', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '24px' }}>
            <div className="section-header" style={{ marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="section-title" style={{ fontSize: '14px', fontWeight: 700, letterSpacing: '1.5px', textTransform: 'uppercase' }}>TOP DROPOUT REASONS</div>
              <div style={{ background: 'rgba(232,0,29,0.1)', color: 'var(--red)', fontSize: '10px', fontWeight: 700, padding: '4px 10px', borderRadius: '4px', border: '1px solid rgba(232,0,29,0.2)' }}>LOST LEADS</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', padding: '6px 8px', borderBottom: '1px solid var(--border)', marginBottom: '2px' }}>
              <span style={{ flex: 1, color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Reason</span>
              <span style={{ minWidth: '60px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Count</span>
              <span style={{ minWidth: '40px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>%</span>
            </div>
            <div className="scrollable" style={{ maxHeight: '400px', overflowY: 'auto', paddingRight: '4px' }}>
              {(() => {
                // Dropout reasons are now lost-only from the API, so totals reconcile with TOTAL LOST.
                const adjustedReasons = dropoutReasons
                  .filter(r => (r.count || 0) > 0)
                  .sort((a, b) => (b.count || 0) - (a.count || 0));

                if (adjustedReasons.length === 0) {
                  return (
                    <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--muted)' }}>
                      <div style={{ fontSize: '32px', marginBottom: '12px' }}>📊</div>
                      <div style={{ fontSize: '14px' }}>Gathering dropout intel...</div>
                    </div>
                  );
                }

                const total = adjustedReasons.reduce((acc, x) => acc + (x.count || 0), 0) || 1;
                const maxCount = Math.max(...adjustedReasons.map(x => x.count || 0));
                return adjustedReasons.slice(0, 10).map((r, i) => {
                  const pct = ((r.count / total) * 100).toFixed(1);
                  const barWidth = maxCount > 0 ? (r.count / maxCount) * 100 : 0;
                  return (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', padding: '7px 8px', borderRadius: '6px', transition: 'background 0.2s', position: 'relative' }}
                      onMouseOver={(e) => { e.currentTarget.style.background = 'var(--surface)'; }}
                      onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${barWidth}%`, background: 'rgba(232,0,29,0.05)', borderRadius: '6px', pointerEvents: 'none' }}></div>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#E8001D', flexShrink: 0, marginRight: '8px', opacity: 1 - i * 0.08 }}></span>
                      <span style={{ flex: 1, color: 'var(--text)', fontFamily: 'Space Mono, monospace', fontSize: '10px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', position: 'relative' }}>{r.dropout_reason || 'Other'}</span>
                      <span style={{ minWidth: '60px', textAlign: 'right', color: '#E8001D', fontFamily: 'Space Mono, monospace', fontSize: '12px', fontWeight: 700, position: 'relative' }}>{fmtN(r.count)}</span>
                      <span style={{ minWidth: '40px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', position: 'relative' }}>{pct}%</span>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}
        {isDropoutLoading ? (
          <div className="skeleton skeleton-chart"></div>
        ) : (
          <div className="chart-card" style={{ display: 'flex', flexDirection: 'column', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '24px' }}>
            <div className="section-header" style={{ marginBottom: '20px' }}>
              <div className="section-title" style={{ fontSize: '14px', fontWeight: 700, letterSpacing: '1.5px', textTransform: 'uppercase' }}>DROPOUT BY ZONE</div>
            </div>
            <div style={{ height: '220px' }}>
              <canvas ref={dropoutZoneChartRef}></canvas>
            </div>
            <div style={{ marginTop: '16px', borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', padding: '6px 8px', borderBottom: '1px solid var(--border)', marginBottom: '2px' }}>
                <span style={{ flex: 1, color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Zone</span>
                <span style={{ minWidth: '50px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Lost</span>
                <span style={{ minWidth: '50px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Won</span>
                <span style={{ minWidth: '40px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>%Lost</span>
              </div>
              {(() => {
                const managers: Record<string, { lost: number, won: number }> = {};
                leadStatusData.forEach(d => {
                  const mgr = d.zhmanager || 'Unassigned';
                  if (!managers[mgr]) managers[mgr] = { lost: 0, won: 0 };
                  const status = d.status?.toLowerCase();
                  const count = Number(d['count(*)']) || 0;
                  if (status === 'lost') managers[mgr].lost += count;
                  else if (status === 'won') managers[mgr].won += count;
                });
                return Object.entries(managers).sort((a, b) => b[1].lost - a[1].lost).map(([mgr, data], idx) => {
                  const total = data.lost + data.won || 1;
                  const lostPct = ((data.lost / total) * 100).toFixed(1);
                  return (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', padding: '5px 8px', borderRadius: '6px', transition: 'background 0.2s' }}
                      onMouseOver={(e) => { e.currentTarget.style.background = 'var(--surface)'; }}
                      onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#4D9EFF', flexShrink: 0, marginRight: '8px' }}></span>
                      <span style={{ flex: 1, color: 'var(--text)', fontFamily: 'Space Mono, monospace', fontSize: '10px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{mgr}</span>
                      <span style={{ minWidth: '50px', textAlign: 'right', color: '#E8001D', fontFamily: 'Space Mono, monospace', fontSize: '11px', fontWeight: 700 }}>{fmtN(data.lost)}</span>
                      <span style={{ minWidth: '50px', textAlign: 'right', color: '#00E5A0', fontFamily: 'Space Mono, monospace', fontSize: '11px', fontWeight: 700 }}>{fmtN(data.won)}</span>
                      <span style={{ minWidth: '40px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px' }}>{lostPct}%</span>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}
      </div>

      <div className="grid-2" style={{ marginTop: '20px' }}>
        {isDropoutLoading ? (
          <div className="skeleton skeleton-chart"></div>
        ) : (
          <div className="chart-card" style={{ display: 'flex', flexDirection: 'column' }}>
            <div className="section-header">
              <div className="section-title">Last Activity Outcome</div>
            </div>
            <div style={{ height: '220px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div style={{ width: '200px', height: '200px' }}>
                <canvas ref={activityChartRef}></canvas>
              </div>
            </div>
            <div style={{ marginTop: '16px', borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', padding: '6px 8px', borderBottom: '1px solid var(--border)', marginBottom: '2px' }}>
                <span style={{ flex: 1, color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Status</span>
                <span style={{ minWidth: '60px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Count</span>
                <span style={{ minWidth: '40px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>%</span>
              </div>
              {(() => {
                const statusCounts: Record<string, number> = {};
                leadStatusData.forEach(d => {
                  const s = d.status || 'Unknown';
                  statusCounts[s] = (statusCounts[s] || 0) + (Number(d['count(*)']) || 0);
                });
                const total = Object.values(statusCounts).reduce((a, b) => a + b, 0) || 1;
                return Object.entries(statusCounts).sort((a, b) => b[1] - a[1]).map(([status, count], idx) => {
                  const lower = status.toLowerCase();
                  let color = '#888899';
                  if (lower.includes('lost')) color = '#E8001D';
                  else if (lower.includes('won')) color = '#00E5A0';
                  else if (lower.includes('open') || lower.includes('pending')) color = '#FFB547';
                  const pct = ((count / total) * 100).toFixed(1);
                  return (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', padding: '5px 8px', borderRadius: '6px', transition: 'background 0.2s' }}
                      onMouseOver={(e) => { e.currentTarget.style.background = 'var(--surface)'; }}
                      onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: color, flexShrink: 0, marginRight: '8px' }}></span>
                      <span style={{ flex: 1, color: 'var(--text)', fontFamily: 'Space Mono, monospace', fontSize: '11px' }}>{status}</span>
                      <span style={{ minWidth: '60px', textAlign: 'right', color: color, fontFamily: 'Space Mono, monospace', fontSize: '12px', fontWeight: 700 }}>{fmtN(count)}</span>
                      <span style={{ minWidth: '40px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px' }}>{pct}%</span>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        )}
        {isDropoutLoading ? (
          <div className="skeleton skeleton-chart"></div>
        ) : (
          <div className="chart-card" style={{ display: 'flex', flexDirection: 'column' }}>
            <div className="section-header">
              <div className="section-title">Lost vs Won {(period === 'Current Month' || period === 'Last Month') ? 'Week-wise' : 'Monthly'} Trend</div>
            </div>
            <div style={{ height: '220px', display: 'flex', alignItems: 'center' }}>
              <canvas ref={lostWonChartRef}></canvas>
            </div>
            <div style={{ marginTop: '16px', borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', padding: '6px 8px', borderBottom: '1px solid var(--border)', marginBottom: '2px' }}>
                <span style={{ flex: 1, color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Period</span>
                <span style={{ minWidth: '50px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Lost</span>
                <span style={{ minWidth: '50px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Open</span>
                <span style={{ minWidth: '50px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Won</span>
              </div>
              {dropoutTrend.map((t, idx) => {
                const counts = { lost: 0, open: 0, won: 0 };
                t.status.forEach((d: any) => {
                  const s = d.status?.toLowerCase();
                  const count = Number(d['count(*)']) || 0;
                  if (s === 'lost') counts.lost += count;
                  else if (s === 'open' || s === 'pending') counts.open += count;
                  else if (s === 'won') counts.won += count;
                });
                return (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', padding: '5px 8px', borderRadius: '6px', transition: 'background 0.2s' }}
                    onMouseOver={(e) => { e.currentTarget.style.background = 'var(--surface)'; }}
                    onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; }}
                  >
                    <span style={{ flex: 1, color: 'var(--text)', fontFamily: 'Space Mono, monospace', fontSize: '10px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.label}</span>
                    <span style={{ minWidth: '50px', textAlign: 'right', color: '#E8001D', fontFamily: 'Space Mono, monospace', fontSize: '11px', fontWeight: 700 }}>{fmtN(counts.lost)}</span>
                    <span style={{ minWidth: '50px', textAlign: 'right', color: '#FFB547', fontFamily: 'Space Mono, monospace', fontSize: '11px', fontWeight: 700 }}>{fmtN(counts.open)}</span>
                    <span style={{ minWidth: '50px', textAlign: 'right', color: '#00E5A0', fontFamily: 'Space Mono, monospace', fontSize: '11px', fontWeight: 700 }}>{fmtN(counts.won)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <InsightsSection insightsData={insightsData} isInsightsLoading={isInsightsLoading} period={period} />
    </div>
  );
}
