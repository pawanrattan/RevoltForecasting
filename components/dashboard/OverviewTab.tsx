"use client";

import React, { useEffect, useState, useRef } from "react";
import Chart from "chart.js/auto";
import { getDateRange, getSixMonthRanges, getReferenceDate } from '@/lib/constant';
import apiClient from "@/lib/apiClient";
import { useDashboardStore } from "@/store/dashboardStore";
import { fmt, fmtN, pctN, chartDefaults, parseLeadData, fetchPeriodData, aggregateResults, FunnelArrow } from "./shared";
import { InsightsSection } from "./InsightsSection";

export default function OverviewTab({ period, setGlobalLeadsData }: { period: string, setGlobalLeadsData?: (data: any) => void }) {
  const [isKpiLoading, setIsKpiLoading] = useState(true);
  const [isMainTrendLoading, setIsMainTrendLoading] = useState(true);
  const [isDistributionLoading, setIsDistributionLoading] = useState(true);
  const [isInsightsLoading, setIsInsightsLoading] = useState(true);

  const [data, setData] = useState({ totalLeads: 0, attended: 0, tr_scheduled: 0, tr_completed: 0, bookings: 0, retail: 0 });
  const [monthlyData, setMonthlyData] = useState<any[]>([]);
  const [zoneData, setZoneData] = useState<{labels: string[], data: number[]} | null>(null);
  const [modelData, setModelData] = useState<{labels: string[], data: number[]} | null>(null);
  const [statusData, setStatusData] = useState<{labels: string[], data: number[]} | null>(null);
  const [insightsData, setInsightsData] = useState<any>(null);
  const [hiddenModelItems, setHiddenModelItems] = useState<Set<number>>(new Set());
  const [hiddenZoneItems, setHiddenZoneItems] = useState<Set<number>>(new Set());

  const monthlyChartRef = useRef<HTMLCanvasElement>(null);
  const modelChartRef = useRef<HTMLCanvasElement>(null);
  const zoneShareRef = useRef<HTMLCanvasElement>(null);
  const statusChartRef = useRef<HTMLCanvasElement>(null);

  const chartInstance = useRef<Chart | null>(null);
  const zoneChartInstance = useRef<Chart | null>(null);
  const modelChartInstance = useRef<Chart | null>(null);
  const statusChartInstance = useRef<Chart | null>(null);

  // Zustand Store
  const { cache, setCache } = useDashboardStore();

  useEffect(() => {
    let active = true;

    const fetchData = async () => {
      const cacheKey = `${period}_Overview`;
      const cachedData = cache[cacheKey];

      if (cachedData) {
        setData(cachedData.data);
        if (setGlobalLeadsData) setGlobalLeadsData(cachedData.data);
        setMonthlyData(cachedData.monthlyData);
        setZoneData(cachedData.zoneData);
        setModelData(cachedData.modelData);
        setStatusData(cachedData.statusData);
        setIsKpiLoading(false);
        setIsMainTrendLoading(false);
        setIsDistributionLoading(false);
        return;
      }

      setIsKpiLoading(true);
      setIsMainTrendLoading(true);
      setIsDistributionLoading(true);

      try {
        let actualData: any;
        let mData: any;
        let zd: any;
        let md: any;
        let sd: any;

        const [overallResp, zoneResp, modelResp, statusResp] = await Promise.all([
          fetchPeriodData(period, '/api/leads/overallLeadData'),
          fetchPeriodData(period, '/api/leads/zonewiseLeadData'),
          fetchPeriodData(period, '/api/leads/modelwiseLeadData'),
          fetchPeriodData(period, '/api/leads/leadstatuswiseData')
        ]);

        if (active) {
          const agg = { totalLeads: 0, attended: 0, tr_scheduled: 0, tr_completed: 0, bookings: 0, retail: 0 };
          mData = overallResp.trendData.map(t => {
            const parsed = parseLeadData(t.data);
            agg.totalLeads += parsed.totalLeads;
            agg.attended += parsed.attended;
            agg.tr_scheduled += parsed.tr_scheduled;
            agg.tr_completed += parsed.tr_completed;
            agg.bookings += parsed.bookings;
            agg.retail += parsed.retail;
            return { label: t.label, data: parsed };
          });
          actualData = agg;

          const aggZone = aggregateResults(zoneResp.trendData, 'zhmanager', ['COUNT(opportunityid)', 'totalLeads', 'total_leads']);
          const aggModel = aggregateResults(modelResp.trendData, 'model', ['COUNT(opportunityid)', 'totalLeads', 'total_leads']);
          const aggStatus = aggregateResults(statusResp.trendData, 'status', ['COUNT(opportunityid)', 'totalLeads', 'total_leads']);

          const extractLabelsAndData = (dataRes: any[], labelKey: string) => {
            return {
              labels: dataRes.map(x => x[labelKey] || "Unknown"),
              data: dataRes.map(x => Number(x['COUNT(opportunityid)'] || x.totalLeads || x.total_leads) || 0)
            };
          };

          zd = extractLabelsAndData(aggZone, 'zhmanager');
          md = extractLabelsAndData(aggModel, 'model');
          sd = extractLabelsAndData(aggStatus, 'status');
        }

        if (active) {
          setData(actualData);
          if (setGlobalLeadsData) setGlobalLeadsData(actualData);
          setMonthlyData(mData);
          setZoneData(zd);
          setModelData(md);
          setStatusData(sd);

          setCache(cacheKey, { data: actualData, monthlyData: mData, zoneData: zd, modelData: md, statusData: sd });
        }
      } catch (err) {
        console.error("Error fetching overview data:", err);
      } finally {
        if (active) {
          setIsKpiLoading(false);
          setIsMainTrendLoading(false);
          setIsDistributionLoading(false);
        }
      }
    };

    fetchData();

    return () => { active = false; };
  }, [period, setGlobalLeadsData]);

  useEffect(() => {
    let active = true;
    const fetchInsights = async () => {
      const insightsKey = `insights_1_${getReferenceDate()}`;
      if (cache[insightsKey]) {
        setInsightsData(cache[insightsKey]);
        setIsInsightsLoading(false);
        return;
      }

      try {
        const iRes = await apiClient.get(`/api/leads/insights?analysis_date=${getReferenceDate()}&page_no=1`);
        if (active && iRes.data) {
          const insData = iRes.data;
          setInsightsData(insData);
          setCache(insightsKey, insData);
        }
      } catch (err) {
        console.error("Error fetching insights for Overview", err);
      } finally {
        if (active) setIsInsightsLoading(false);
      }
    };

    setIsInsightsLoading(true);
    fetchInsights();
    return () => { active = false; };
  }, [period]);

  useEffect(() => {
    if (monthlyChartRef.current && monthlyData && monthlyData.length > 0) {
      if (chartInstance.current) chartInstance.current.destroy();

      chartInstance.current = new Chart(monthlyChartRef.current, {
        type: 'bar',
        data: {
          labels: monthlyData.map(m => m.label),
          datasets: [
            { label: 'Total Leads', data: monthlyData.map(m => m.data.totalLeads || 0), backgroundColor: 'rgba(43,168,162,0.2)', borderColor: '#2BA8A2', borderWidth: 1.5, borderRadius: 4, order: 2 },
            { label: 'Attended', data: monthlyData.map(m => m.data.attended || 0), backgroundColor: 'rgba(255,210,63,0.15)', borderColor: '#FFD23F', borderWidth: 1.5, borderRadius: 4, order: 3 },
            { label: 'Retail', data: monthlyData.map(m => m.data.retail || 0), type: 'line', borderColor: '#EF6C4A', backgroundColor: 'rgba(239,108,74,0.1)', tension: 0.4, pointBackgroundColor: '#EF6C4A', pointRadius: 4, fill: true, order: 1, yAxisID: 'y1' },
          ]
        },
        options: {
          ...chartDefaults,
          scales: {
            ...chartDefaults.scales,
            y1: { type:'linear', position:'right', ticks:{color:'#6B8E8C',font:{family:'Space Mono',size:10}}, grid:{display:false}, title:{display:true,text:'Retail',color:'#EF6C4A',font:{size:10}} }
          }
        } as any
      });
    }
  }, [monthlyData]);

  useEffect(() => {
    if (zoneShareRef.current && zoneData) {
      if (zoneChartInstance.current) zoneChartInstance.current.destroy();
      zoneChartInstance.current = new Chart(zoneShareRef.current, {
        type: 'doughnut',
        data: {
          labels: zoneData.labels,
          datasets: [{ data: zoneData.data, backgroundColor: ['#2BA8A2', '#FFD23F', '#EF6C4A', '#5DADE2', '#3CC4BD'], borderWidth: 0 }]
        },
        options: { responsive: true, maintainAspectRatio: true, cutout:'65%', plugins:{ legend:{ display: false } } }
      });
    }
  }, [zoneData]);

  useEffect(() => {
    if (modelChartRef.current && modelData) {
      if (modelChartInstance.current) modelChartInstance.current.destroy();
      modelChartInstance.current = new Chart(modelChartRef.current, {
        type: 'doughnut',
        data: {
          labels: modelData.labels,
          datasets: [{ data: modelData.data, backgroundColor: ['#EF6C4A','#2BA8A2','#FFD23F','#5DADE2','#3CC4BD'], borderWidth: 0, hoverBorderWidth: 2, hoverBorderColor: '#fff' }]
        },
        options: { responsive: true, maintainAspectRatio: true, cutout:'65%', plugins:{ legend:{ display: false } } }
      });
    }
  }, [modelData]);

  useEffect(() => {
    if (statusChartRef.current && statusData) {
      if (statusChartInstance.current) statusChartInstance.current.destroy();
      statusChartInstance.current = new Chart(statusChartRef.current, {
        type: 'doughnut',
        data: {
          labels: statusData.labels,
          datasets: [{ 
            data: statusData.data, 
            backgroundColor: statusData.labels.map(l => l.toLowerCase() === 'lost' ? '#EF6C4A55' : l.toLowerCase() === 'open' ? '#FFD23F55' : l.toLowerCase() === 'won' ? '#27AE6055' : '#6B8E8C55'), 
            borderColor: statusData.labels.map(l => l.toLowerCase() === 'lost' ? '#EF6C4A' : l.toLowerCase() === 'open' ? '#FFD23F' : l.toLowerCase() === 'won' ? '#27AE60' : '#6B8E8C'), 
            borderWidth: 1.5 
          }]
        },
        options: { responsive: true, maintainAspectRatio: true, cutout:'60%', plugins:{ legend:{ position:'bottom' as const, labels:{color:'#6B8E8C',font:{family:'Space Mono',size:9},padding:10} } } }
      });
    }
  }, [statusData]);

  const stages = [
    {key:'totalLeads', label:'Total\nLeads', color:'#2BA8A2'},
    {key:'attended', label:'Leads\nAttended', color:'#3CC4BD'},
    {key:'tr_scheduled', label:'TR\nScheduled', color:'#FFD23F'},
    {key:'tr_completed', label:'TR\nCompleted', color:'#EF6C4A'},
    {key:'bookings', label:'Booking\nDone', color:'#D45233'},
    {key:'retail', label:'Retail\n/ Won', color:'#27AE60'},
  ] as const;

  return (
    <div className="panel active">
      <div className="kpi-row">
        {isKpiLoading ? (
          Array(6).fill(0).map((_, i) => <div key={i} className="skeleton skeleton-kpi"></div>)
        ) : (
          <>
            <div className="kpi-card" style={{"--accent-color": "var(--primary)"} as any}>
              <div className="kpi-label">Total Leads</div>
              <div className="kpi-value">{fmtN(data.totalLeads)}</div>
              <div className="kpi-sub">Dynamic Count</div>
            </div>
            <div className="kpi-card" style={{"--accent-color": "var(--primary-light)"} as any}>
              <div className="kpi-label">Attended</div>
              <div className="kpi-value">{fmtN(data.attended)}</div>
              <div className="kpi-sub"><span className={pctN(data.attended, data.totalLeads) >= 70 ? "kpi-pct good" : pctN(data.attended, data.totalLeads) >= 40 ? "kpi-pct warn" : "kpi-pct bad"}>{pctN(data.attended, data.totalLeads)}%</span> Attend Rate</div>
            </div>
            <div className="kpi-card" style={{"--accent-color": "var(--accent)"} as any}>
              <div className="kpi-label">TR Scheduled</div>
              <div className="kpi-value">{fmtN(data.tr_scheduled)}</div>
              <div className="kpi-sub"><span className="kpi-pct warn">{pctN(data.tr_scheduled, data.attended)}%</span> of Attended</div>
            </div>
            <div className="kpi-card" style={{"--accent-color": "var(--coral)"} as any}>
              <div className="kpi-label">TR Completed</div>
              <div className="kpi-value">{fmtN(data.tr_completed)}</div>
              <div className="kpi-sub"><span className="kpi-pct warn">{pctN(data.tr_completed, data.tr_scheduled)}%</span> TR Conv.</div>
            </div>
            <div className="kpi-card" style={{"--accent-color": "var(--coral-dark)"} as any}>
              <div className="kpi-label">Bookings</div>
              <div className="kpi-value">{fmtN(data.bookings)}</div>
              <div className="kpi-sub"><span className="kpi-pct good">{pctN(data.bookings, data.tr_completed)}%</span> of TR Done</div>
            </div>
            <div className="kpi-card" style={{"--accent-color": "var(--success)"} as any}>
              <div className="kpi-label">Retail / Won</div>
              <div className="kpi-value">{fmtN(data.retail)}</div>
              <div className="kpi-sub"><span className="kpi-pct good">{pctN(data.retail, data.totalLeads)}%</span> Lead-to-Retail</div>
            </div>
          </>
        )}
      </div>

      <div className="grid-2">
        {isKpiLoading ? (
          <div className="skeleton skeleton-funnel"></div>
        ) : (
          <div className="funnel-section" style={{marginBottom:0}}>
            <div className="section-header">
              <div className="section-title">Aggregate Funnel</div>
              <div className="section-tag">{period.toUpperCase()}</div>
            </div>
            <div id="agg-funnel">
              <div className="funnel-steps">
                {stages.map((s, i) => {
                  const val = (data as any)[s.key] || 0;
                  const total = data.totalLeads || 1;
                  const pctOfTotal = pctN(val, total);
                  const prevVal = i > 0 ? ((data as any)[stages[i-1].key] || 1) : 1;
                  const pctOfPrev = i > 0 ? pctN(val, prevVal) : 100;
                  
                  return (
                    <div className="funnel-step" key={s.key}>
                      <div className="funnel-bar-wrapper">
                        <div className="funnel-label" dangerouslySetInnerHTML={{__html: s.label.replace('\n','<br>')}}></div>
                        <div className="funnel-bar-container" style={{height: '100%'}}>
                          <div className="funnel-bar" style={{background: s.color+'15', border: `1px solid ${s.color}66`, height: '70px', width: '100%', borderRadius: '10px'}}>
                             <div className="funnel-count" style={{color:s.color, fontSize:'20px'}}>{fmt(val)}</div>
                             <div className="funnel-pct" style={{color: s.color+'99', fontSize:'10px'}}>{pctOfTotal.toFixed(1)}%</div>
                          </div>
                          {i < stages.length - 1 && i !== 2 && (
                            <FunnelArrow direction="right" />
                          )}


                        </div>
                        <div className="funnel-conv" style={{marginTop: '10px'}}>
                          {i > 0 ? `conv: ${pctOfPrev.toFixed(1)}%` : 'Base'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        {isMainTrendLoading ? (
          <div className="skeleton skeleton-chart"></div>
        ) : (
          <div className="chart-card">
            <div className="section-header">
              <div className="section-title">{(period === 'Current Month' || period === 'Last Month') ? 'Week-wise' : 'Monthly'} Lead & Retail Trend</div>
            </div>
            <canvas ref={monthlyChartRef}></canvas>
          </div>
        )}
      </div>

      <div className="grid-2" style={{marginTop:'20px'}}>
        {isDistributionLoading ? (
          <>
            <div className="skeleton skeleton-chart"></div>
            <div className="skeleton skeleton-chart"></div>
          </>
        ) : (
          <>
            <div className="chart-card">
              <div className="section-header">
                <div className="section-title">Model Mix</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ flex: '0 0 45%', maxWidth: '45%' }}>
                  <canvas ref={modelChartRef}></canvas>
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', padding: '6px 8px', borderBottom: '1px solid var(--border)', marginBottom: '2px' }}>
                    <span style={{ flex: 1, color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Bike</span>
                    <span style={{ minWidth: '60px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Leads</span>
                    <span style={{ minWidth: '40px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>%</span>
                  </div>
                  {modelData && modelData.labels.map((label, idx) => {
                    const colors = ['#EF6C4A','#2BA8A2','#FFD23F','#5DADE2','#3CC4BD'];
                    const total = modelData.data.reduce((a, b) => a + b, 0) || 1;
                    const value = modelData.data[idx] || 0;
                    const pct = ((value / total) * 100).toFixed(1);
                    const isHidden = hiddenModelItems.has(idx);
                    return (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', padding: '5px 8px', cursor: 'pointer', opacity: isHidden ? 0.5 : 1, borderRadius: '6px', transition: 'background 0.2s' }}
                        onMouseOver={(e) => { e.currentTarget.style.background = 'var(--surface)'; }}
                        onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; }}
                        onClick={() => {
                          const chart = modelChartInstance.current;
                          if (chart) {
                            const meta = chart.getDatasetMeta(0);
                            const wasHidden = (meta.data[idx] as any)?.hidden;
                            (meta.data[idx] as any).hidden = !wasHidden;
                            chart.update();
                            setHiddenModelItems(prev => {
                              const next = new Set(prev);
                              if (wasHidden) next.delete(idx); else next.add(idx);
                              return next;
                            });
                          }
                        }}
                      >
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: colors[idx % colors.length], flexShrink: 0, marginRight: '8px' }}></span>
                        <span style={{ flex: 1, color: 'var(--text)', fontFamily: 'Space Mono, monospace', fontSize: '11px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: isHidden ? 'line-through' : 'none' }}>{label}</span>
                        <span style={{ minWidth: '60px', textAlign: 'right', color: 'var(--text)', fontFamily: 'Space Mono, monospace', fontSize: '12px', fontWeight: 700, textDecoration: isHidden ? 'line-through' : 'none' }}>{fmtN(value)}</span>
                        <span style={{ minWidth: '40px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textDecoration: isHidden ? 'line-through' : 'none' }}>{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="chart-card">
              <div className="section-header">
                <div className="section-title">Zone Contribution</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div style={{ flex: '0 0 45%', maxWidth: '45%' }}>
                  <canvas ref={zoneShareRef}></canvas>
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', padding: '6px 8px', borderBottom: '1px solid var(--border)', marginBottom: '2px' }}>
                    <span style={{ flex: 1, color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>ZH Manager</span>
                    <span style={{ minWidth: '60px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Leads</span>
                    <span style={{ minWidth: '40px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>%</span>
                  </div>
                  {zoneData && zoneData.labels.map((label, idx) => {
                    const colors = ['#2BA8A2', '#FFD23F', '#EF6C4A', '#5DADE2', '#3CC4BD'];
                    const total = zoneData.data.reduce((a, b) => a + b, 0) || 1;
                    const value = zoneData.data[idx] || 0;
                    const pct = ((value / total) * 100).toFixed(1);
                    const isHidden = hiddenZoneItems.has(idx);
                    return (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', padding: '5px 8px', cursor: 'pointer', opacity: isHidden ? 0.5 : 1, borderRadius: '6px', transition: 'background 0.2s' }}
                        onMouseOver={(e) => { e.currentTarget.style.background = 'var(--surface)'; }}
                        onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; }}
                        onClick={() => {
                          const chart = zoneChartInstance.current;
                          if (chart) {
                            const meta = chart.getDatasetMeta(0);
                            const wasHidden = (meta.data[idx] as any)?.hidden;
                            (meta.data[idx] as any).hidden = !wasHidden;
                            chart.update();
                            setHiddenZoneItems(prev => {
                              const next = new Set(prev);
                              if (wasHidden) next.delete(idx); else next.add(idx);
                              return next;
                            });
                          }
                        }}
                      >
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: colors[idx % colors.length], flexShrink: 0, marginRight: '8px' }}></span>
                        <span style={{ flex: 1, color: 'var(--text)', fontFamily: 'Space Mono, monospace', fontSize: '11px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', textDecoration: isHidden ? 'line-through' : 'none' }}>{label}</span>
                        <span style={{ minWidth: '60px', textAlign: 'right', color: 'var(--text)', fontFamily: 'Space Mono, monospace', fontSize: '12px', fontWeight: 700, textDecoration: isHidden ? 'line-through' : 'none' }}>{fmtN(value)}</span>
                        <span style={{ minWidth: '40px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textDecoration: isHidden ? 'line-through' : 'none' }}>{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            {/* <div className="chart-card">
              <div className="section-header">
                <div className="section-title">Lead Status Split</div>
              </div>
              <canvas ref={statusChartRef}></canvas>
            </div> */}
          </>
        )}
      </div>

      <InsightsSection insightsData={insightsData} isInsightsLoading={isInsightsLoading} period={period} />
    </div>
  );
}
