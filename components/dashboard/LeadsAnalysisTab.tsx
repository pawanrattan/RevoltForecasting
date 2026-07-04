"use client";

import React, { useEffect, useState, useRef } from "react";
import Chart from "chart.js/auto";
import { useDashboardStore } from "@/store/dashboardStore";
import { fmtN, fetchPeriodData, chartDefaults } from "./shared";
import { InsightsSection } from "./InsightsSection";
import { getReferenceDate } from "@/lib/constant";
import apiClient from "@/lib/apiClient";

export default function LeadsAnalysisTab({ period }: { period: string }) {
  const [isLoading, setIsLoading] = useState(true);
  const [leadSources, setLeadSources] = useState<any[]>([]);
  const [platformData, setPlatformData] = useState<Record<string, any[]>>({});
  const [trendChartData, setTrendChartData] = useState<any[]>([]);
  const [insightsData, setInsightsData] = useState<any>(null);
  const [isInsightsLoading, setIsInsightsLoading] = useState(true);

  const barChartRef = useRef<HTMLCanvasElement>(null);
  const pieChartRef = useRef<HTMLCanvasElement>(null);
  const lineChartRef = useRef<HTMLCanvasElement>(null);

  const barChartInstance = useRef<Chart | null>(null);
  const pieChartInstance = useRef<Chart | null>(null);
  const lineChartInstance = useRef<Chart | null>(null);

  const platformPieChartRef = useRef<HTMLCanvasElement>(null);
  const metaSubChartRef = useRef<HTMLCanvasElement>(null);
  const googleSubChartRef = useRef<HTMLCanvasElement>(null);

  const platformPieInstance = useRef<Chart | null>(null);
  const metaSubInstance = useRef<Chart | null>(null);
  const googleSubInstance = useRef<Chart | null>(null);
  
  const { cache, setCache } = useDashboardStore();

  useEffect(() => {
    let active = true;

    const fetchData = async () => {
      const cacheKey = `${period}_LeadsAnalysis`;
      const cachedData = cache[cacheKey];

      if (cachedData && cachedData.trendChartData) {
        setLeadSources(cachedData.leadSources);
        setPlatformData(cachedData.platformData);
        setTrendChartData(cachedData.trendChartData);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);

      try {
        const { trendData } = await fetchPeriodData(period, '/api/leads/funnel/paidLeadSourceData');
        
        if (active) {
          const globalLeadSources: Record<string, number> = {};
          const globalMetaGoogle: Record<string, { cat: string, src: string, count: number }> = {};
          const tData: any[] = [];

          trendData.forEach(t => {
             const resData = t.data;
             let dayTotal = 0;
             let dayGoogle = 0;
             let dayMeta = 0;

             if (resData) {
               (resData.leadSources || []).forEach((ls: any) => {
                  const k = ls.revsourcetype || 'Unknown';
                  globalLeadSources[k] = (globalLeadSources[k] || 0) + (Number(ls.count) || 0);
                  dayTotal += (Number(ls.count) || 0);
               });
               
               (resData.googleMetaLeadData || []).forEach((gm: any) => {
                  const cat = gm.googlemetacategory || 'Others';
                  const src = gm.leadoriginalsource || 'Direct / Form';
                  const k = `${cat}||${src}`;
                  if (!globalMetaGoogle[k]) {
                      globalMetaGoogle[k] = { cat, src, count: 0 };
                  }
                  globalMetaGoogle[k].count += (Number(gm['count(*)']) || 0);
                  if (cat === 'Google') dayGoogle += (Number(gm['count(*)']) || 0);
                  else if (cat === 'Meta') dayMeta += (Number(gm['count(*)']) || 0);
               });
             }
             
             tData.push({ label: t.label, total: dayTotal, google: dayGoogle, meta: dayMeta });
          });

          const finalLeadSources = Object.keys(globalLeadSources)
            .map(k => ({ revsourcetype: k, count: globalLeadSources[k] }))
            .sort((a,b) => b.count - a.count);

          const finalMetaGoogle = Object.values(globalMetaGoogle)
            .sort((a: any, b: any) => b.count - a.count);

          const pData: Record<string, any[]> = {};
          finalMetaGoogle.forEach(item => {
             const cat = item.cat;
             if (!pData[cat]) pData[cat] = [];
             pData[cat].push(item);
          });

          setLeadSources(finalLeadSources);
          setPlatformData(pData);
          setTrendChartData(tData);
          setCache(cacheKey, { leadSources: finalLeadSources, platformData: pData, trendChartData: tData });
        }
      } catch (err) {
        console.error("Error fetching leads analysis data:", err);
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    fetchData();

    return () => { active = false; };
  }, [period]);

  useEffect(() => {
    let active = true;
    const fetchInsights = async () => {
      const insightsKey = `insights_6_${getReferenceDate()}`;
      if (cache[insightsKey]) {
        setInsightsData(cache[insightsKey]);
        setIsInsightsLoading(false);
        return;
      }

      try {
        const iRes = await apiClient.get(`/api/leads/insights?analysis_date=${getReferenceDate()}&page_no=6`);
        if (active && iRes.data) {
          const insData = iRes.data;
          setInsightsData(insData);
          setCache(insightsKey, insData);
        }
      } catch (err) {
        console.error("Error fetching insights for Leads Analysis", err);
      } finally {
        if (active) setIsInsightsLoading(false);
      }
    };

    setIsInsightsLoading(true);
    fetchInsights();
    return () => { active = false; };
  }, [period]);

  useEffect(() => {
    if (barChartRef.current && leadSources && leadSources.length > 0) {
      if (barChartInstance.current) barChartInstance.current.destroy();
      const topSources = leadSources.slice(0, 7);
      const palette = ['#4D9EFF', '#FFB547', '#00E5A0', '#9B6FFF', '#E8001D', '#F368E0', '#52BE80'];
      barChartInstance.current = new Chart(barChartRef.current, {
        type: 'pie',
        data: {
          labels: topSources.map(ls => ls.revsourcetype),
          datasets: [{
            label: 'Lead Count',
            data: topSources.map(ls => ls.count),
            backgroundColor: topSources.map((_, i) => palette[i % palette.length]),
            borderWidth: 0,
            hoverBorderWidth: 2,
            hoverBorderColor: '#fff'
          }]
        },
        options: { responsive: true, maintainAspectRatio: true, plugins: { legend: { display: false } } } as any
      });
    }
  }, [leadSources]);

  useEffect(() => {
    if (pieChartRef.current && leadSources && leadSources.length > 0) {
      if (pieChartInstance.current) pieChartInstance.current.destroy();
      const top5 = leadSources.slice(0, 5);
      pieChartInstance.current = new Chart(pieChartRef.current, {
        type: 'doughnut',
        data: {
          labels: top5.map(ls => ls.revsourcetype),
          datasets: [{
            data: top5.map(ls => ls.count),
            backgroundColor: ['#4D9EFF', '#FFB547', '#00E5A0', '#9B6FFF', '#E8001D'],
            borderWidth: 0,
            hoverBorderWidth: 2,
            hoverBorderColor: '#fff'
          }]
        },
        options: { responsive: true, maintainAspectRatio: true, cutout:'65%', plugins:{ legend:{ position:'bottom' as const, labels:{color:'#888899',font:{family:'Space Mono',size:9},padding:10} } } }
      });
    }
  }, [leadSources]);

  useEffect(() => {
    if (lineChartRef.current && trendChartData && trendChartData.length > 0) {
      if (lineChartInstance.current) lineChartInstance.current.destroy();
      lineChartInstance.current = new Chart(lineChartRef.current, {
        type: 'line',
        data: {
          labels: trendChartData.map(d => d.label),
          datasets: [
            { label: 'Overall Leads', data: trendChartData.map(d => d.total), borderColor: '#9B6FFF', backgroundColor: 'rgba(155,111,255,0.1)', tension: 0.4, fill: true, pointRadius: 4, borderWidth: 2 },
            { label: 'Google', data: trendChartData.map(d => d.google), borderColor: '#FFB547', backgroundColor: 'transparent', tension: 0.4, pointRadius: 3, borderWidth: 2 },
            { label: 'Meta', data: trendChartData.map(d => d.meta), borderColor: '#4D9EFF', backgroundColor: 'transparent', tension: 0.4, pointRadius: 3, borderWidth: 2 }
          ]
        },
        options: chartDefaults as any
      });
    }
  }, [trendChartData]);

  useEffect(() => {
    if (platformPieChartRef.current && Object.keys(platformData).length > 0) {
      const googleTotal = (platformData['Google'] || []).reduce((sum, item) => sum + item.count, 0);
      const metaTotal = (platformData['Meta'] || []).reduce((sum, item) => sum + item.count, 0);
      
      if (googleTotal > 0 || metaTotal > 0) {
        if (platformPieInstance.current) platformPieInstance.current.destroy();
        platformPieInstance.current = new Chart(platformPieChartRef.current, {
          type: 'doughnut',
          data: {
            labels: ['Meta', 'Google'],
            datasets: [{
              data: [metaTotal, googleTotal],
              backgroundColor: ['#4D9EFF', '#FFB547'],
              borderWidth: 0,
              hoverBorderWidth: 2,
              hoverBorderColor: '#fff' // matches the doughnut chart default
            }]
          },
          options: { responsive: true, maintainAspectRatio: false, cutout:'75%', plugins:{ legend:{ position:'right' as const, labels:{color:'#888899',font:{family:'Space Mono',size:11},padding:15} } } }
        });
      }
    }
  }, [platformData]);

  useEffect(() => {
    const renderSubChart = (platform: string, ref: any, instanceRef: React.MutableRefObject<Chart | null>) => {
      const data = platformData[platform] || [];
      if (ref.current && data.length > 0) {
        if (instanceRef.current) instanceRef.current.destroy();
        
        const baseColor = platform === 'Google' ? [255, 181, 71] : [77, 158, 255]; // RGB for amber / blue
        const bgColors = data.map((_, i) => {
          const alpha = Math.max(0.2, 1 - (i * 0.15));
          return `rgba(${baseColor[0]}, ${baseColor[1]}, ${baseColor[2]}, ${alpha})`;
        });

        instanceRef.current = new Chart(ref.current, {
          type: 'bar',
          data: {
            labels: data.map(d => d.src),
            datasets: [{
              data: data.map(d => d.count),
              backgroundColor: bgColors,
              borderRadius: 4,
              borderWidth: 0
            }]
          },
          options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { display: false, grid: { display: false } },
              y: { ticks: { color: '#888899', font: { family: 'Space Mono', size: 10 } }, grid: { display: false, color: 'rgba(255,255,255,0.05)' } }
            }
          }
        });
      }
    };

    renderSubChart('Meta', metaSubChartRef, metaSubInstance);
    renderSubChart('Google', googleSubChartRef, googleSubInstance);
  }, [platformData]);

  const platformKeys = Object.keys(platformData).filter(k => platformData[k].length > 0);

  return (
    <div className="panel active">
      {/* SECTION 1: Lead Sources Overview */}
      <div className="section-header" style={{ marginBottom: '24px' }}>
        <div className="section-title">Lead Sources Overview</div>
        <div className="section-tag">{period.toUpperCase()}</div>
      </div>

      <div className="section-header" style={{ marginBottom: '12px' }}>
        <div className="section-title">Total Leads</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        {isLoading ? (
          <div className="skeleton skeleton-kpi"></div>
        ) : leadSources.length > 0 ? (
          <div className="kpi-card" style={{"--accent-color": '#4D9EFF'} as any}>
            <div className="kpi-label">Total Leads</div>
            <div className="kpi-value" style={{ color: '#4D9EFF' }}>{fmtN(leadSources.reduce((sum, s) => sum + (s.count || 0), 0))}</div>
            <div className="kpi-sub">All Sources</div>
          </div>
        ) : null}
      </div>

      <div className="section-header" style={{ marginBottom: '12px' }}>
        <div className="section-title">Lead Sources Distribution</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '16px' }}>
        {isLoading ? (
          Array(6).fill(0).map((_, i) => <div key={i} className="skeleton skeleton-kpi"></div>)
        ) : leadSources.length > 0 ? (
          leadSources.map((ls, idx) => {
            const totalLeads = leadSources.reduce((sum, s) => sum + (s.count || 0), 0) || 1;
            const ratio = (ls.count || 0) / totalLeads;
            let accentColor: string;
            if (ratio >= 0.3) accentColor = '#1B8C3A';
            else if (ratio >= 0.2) accentColor = '#27AE60';
            else if (ratio >= 0.1) accentColor = '#52BE80';
            else if (ratio >= 0.05) accentColor = '#E67E22';
            else if (ratio >= 0.02) accentColor = '#E74C3C';
            else accentColor = '#C0392B';
            return (
              <div key={idx} className="kpi-card" style={{"--accent-color": accentColor} as any}>
                <div className="kpi-label">{ls.revsourcetype}</div>
                <div className="kpi-value" style={{ color: accentColor }}>{fmtN(ls.count)}</div>
                <div className="kpi-sub">Total Captured</div>
              </div>
            );
          })
        ) : (
           <div style={{ color: 'var(--muted)', padding: '20px' }}>No lead source data available for this period.</div>
        )}
      </div>

      {/* Visualizations Section */}
      {leadSources.length > 0 && (
        <div className="grid-2" style={{ marginTop: '40px' }}>
          {isLoading ? (
            <>
              <div className="skeleton skeleton-chart"></div>
              <div className="skeleton skeleton-chart"></div>
            </>
          ) : (
            <>
              <div className="chart-card" style={{ display: 'flex', flexDirection: 'column' }}>
                <div className="section-header">
                  <div className="section-title">Top Sources Comparison</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
                  <div style={{ flex: '0 0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ width: '180px', height: '180px' }}>
                      <canvas ref={barChartRef}></canvas>
                    </div>
                  </div>
                  <div style={{ flex: 1, minWidth: '220px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', padding: '6px 8px', borderBottom: '1px solid var(--border)', marginBottom: '2px' }}>
                      <span style={{ flex: 1, color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Source</span>
                      <span style={{ minWidth: '50px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Leads</span>
                      <span style={{ minWidth: '40px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>%</span>
                    </div>
                    {leadSources.slice(0, 7).map((ls, idx) => {
                      const total = leadSources.reduce((a, b) => a + (b.count || 0), 0) || 1;
                      const pct = ((ls.count / total) * 100).toFixed(1);
                      const palette = ['#4D9EFF', '#FFB547', '#00E5A0', '#9B6FFF', '#E8001D', '#F368E0', '#52BE80'];
                      return (
                        <div key={idx} style={{ display: 'flex', alignItems: 'center', padding: '5px 8px', borderRadius: '6px', transition: 'background 0.2s' }}
                          onMouseOver={(e) => { e.currentTarget.style.background = 'var(--surface)'; }}
                          onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; }}
                        >
                          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: palette[idx % palette.length], flexShrink: 0, marginRight: '8px' }}></span>
                          <span style={{ flex: 1, color: 'var(--text)', fontFamily: 'Space Mono, monospace', fontSize: '10px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ls.revsourcetype}</span>
                          <span style={{ minWidth: '50px', textAlign: 'right', color: 'var(--text)', fontFamily: 'Space Mono, monospace', fontSize: '11px', fontWeight: 700 }}>{fmtN(ls.count)}</span>
                          <span style={{ minWidth: '40px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px' }}>{pct}%</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="chart-card" style={{ display: 'flex', flexDirection: 'column' }}>
                <div className="section-header">
                  <div className="section-title">{(period === 'Current Month' || period === 'Last Month') ? 'Week-wise' : 'Leads'} Trend</div>
                </div>
                <div style={{ height: '200px', display: 'flex', alignItems: 'center' }}>
                  <canvas ref={lineChartRef}></canvas>
                </div>
                <div style={{ marginTop: '16px', borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', padding: '6px 8px', borderBottom: '1px solid var(--border)', marginBottom: '2px' }}>
                    <span style={{ flex: 1, color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Period</span>
                    <span style={{ minWidth: '50px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Total</span>
                    <span style={{ minWidth: '50px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Google</span>
                    <span style={{ minWidth: '50px', textAlign: 'right', color: '#6B8E8C', fontFamily: 'Space Mono, monospace', fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700 }}>Meta</span>
                  </div>
                  {trendChartData.map((td, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', padding: '5px 8px', borderRadius: '6px', transition: 'background 0.2s' }}
                      onMouseOver={(e) => { e.currentTarget.style.background = 'var(--surface)'; }}
                      onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <span style={{ flex: 1, color: 'var(--text)', fontFamily: 'Space Mono, monospace', fontSize: '10px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{td.label}</span>
                      <span style={{ minWidth: '50px', textAlign: 'right', color: '#9B6FFF', fontFamily: 'Space Mono, monospace', fontSize: '11px', fontWeight: 700 }}>{fmtN(td.total)}</span>
                      <span style={{ minWidth: '50px', textAlign: 'right', color: '#FFB547', fontFamily: 'Space Mono, monospace', fontSize: '11px', fontWeight: 700 }}>{fmtN(td.google)}</span>
                      <span style={{ minWidth: '50px', textAlign: 'right', color: '#4D9EFF', fontFamily: 'Space Mono, monospace', fontSize: '11px', fontWeight: 700 }}>{fmtN(td.meta)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* SECTION 2: Paid Leads Breakdown */}
      <div className="section-header" style={{ marginTop: '40px', marginBottom: '24px' }}>
        <div className="section-title">Paid Leads Breakdown</div>
      </div>

      {isLoading ? (
        <>
          <div className="grid-3" style={{ marginBottom: '24px' }}>
            <div className="skeleton skeleton-kpi"></div>
            <div className="skeleton skeleton-kpi"></div>
            <div className="skeleton skeleton-kpi"></div>
          </div>
          <div className="grid-2">
            <div className="skeleton skeleton-table"></div>
            <div className="skeleton skeleton-table"></div>
          </div>
        </>
      ) : (
        <>
          {/* Top Section: Overall Paid Leads */}
          {(() => {
             const googleData = platformData['Google'] || [];
             const metaData = platformData['Meta'] || [];
             
             const googleTotal = googleData.reduce((sum, item) => sum + item.count, 0);
             const metaTotal = metaData.reduce((sum, item) => sum + item.count, 0);
             const overallTotal = googleTotal + metaTotal;

             return (
               <>
                  <div className="grid-2" style={{ marginBottom: '32px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                      <div className="kpi-card" style={{ "--accent-color": "var(--purple)", height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center' } as any}>
                        <div className="kpi-label">Overall Paid Leads</div>
                        <div className="kpi-value" style={{ color: 'var(--purple)', fontSize: '36px' }}>{fmtN(overallTotal)}</div>
                        <div className="kpi-sub">Combined Google + Meta</div>
                      </div>
                      <div className="grid-2" style={{ gap: '16px' }}>
                        <div className="kpi-card" style={{ "--accent-color": "var(--blue)" } as any}>
                          <div className="kpi-label">Meta Leads</div>
                          <div className="kpi-value" style={{ color: 'var(--blue)' }}>{fmtN(metaTotal)}</div>
                          <div className="kpi-sub">Total Captured</div>
                        </div>
                        <div className="kpi-card" style={{ "--accent-color": "var(--amber)" } as any}>
                          <div className="kpi-label">Google Leads</div>
                          <div className="kpi-value" style={{ color: 'var(--amber)' }}>{fmtN(googleTotal)}</div>
                          <div className="kpi-sub">Total Captured</div>
                        </div>
                      </div>
                    </div>

                    <div className="chart-card">
                      <div className="section-header" style={{ marginBottom: '10px' }}>
                        <div className="section-title">Platform Share</div>
                      </div>
                      <div style={{ height: '220px', width: '100%' }}>
                        <canvas ref={platformPieChartRef}></canvas>
                      </div>
                    </div>
                  </div>

                  {/* Detailed Section: Sub-Source Breakdown */}
                  <div className="section-header" style={{ marginBottom: '24px' }}>
                   <div className="section-title" style={{ fontSize: '14px', color: 'var(--muted)' }}>Sub-Source Breakdown</div>
                 </div>

                 <div className="grid-2">
                   {['Meta', 'Google'].map(platform => {
                     const pd = platform === 'Google' ? googleData : metaData;
                     const accentColor = platform === 'Google' ? 'var(--amber)' : 'var(--blue)';

                     return (
                       <div key={platform} className="panel" style={{ display: 'block', background: 'var(--card2)', border: '1px solid var(--border)', borderRadius: '12px', overflow: 'hidden' }}>
                         <div style={{ padding: '20px', borderBottom: '1px solid var(--border)', background: 'var(--card)' }}>
                           <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                             <div style={{ width: '12px', height: '12px', borderRadius: '3px', background: accentColor }}></div>
                             <span style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text)', fontFamily: 'Barlow Condensed', letterSpacing: '1px' }}>
                               {platform} Sub-Sources
                             </span>
                           </div>
                         </div>
                         
                          <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                            {pd.length > 0 ? (
                              <>
                                {pd.length > 1 && (
                                  <div style={{ height: '180px', width: '100%', background: 'var(--card)', padding: '10px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                                    <canvas ref={platform === 'Google' ? googleSubChartRef : metaSubChartRef}></canvas>
                                  </div>
                                )}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                  {pd.map((item, idx) => (
                                    <div key={idx} style={{ 
                                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                        background: 'var(--card)', padding: '12px 16px', borderRadius: '8px',
                                        border: '1px solid var(--border)', transition: 'border-color 0.2s',
                                    }}>
                                       <span style={{ color: 'var(--text)', fontWeight: 500, fontSize: '13px' }}>
                                         {item.src}
                                       </span>
                                       <span style={{ 
                                         color: 'var(--text)', fontFamily: 'Space Mono', fontSize: '14px', fontWeight: 700,
                                         background: 'var(--surface)', padding: '4px 12px', borderRadius: '20px', border: '1px solid var(--border)'
                                       }}>
                                         {fmtN(item.count)}
                                       </span>
                                    </div>
                                  ))}
                                </div>
                              </>
                            ) : (
                              <div style={{ color: 'var(--muted)', padding: '20px 0', fontSize: '14px', textAlign: 'center', background: 'var(--card)', borderRadius: '8px', border: '1px dashed var(--border)' }}>
                                No specific sub-source data found for {platform}.
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                 </div>
               </>
             );
          })()}
        </>
      )}
      <InsightsSection insightsData={insightsData} isInsightsLoading={isInsightsLoading} period={period} />
    </div>
  );
}
