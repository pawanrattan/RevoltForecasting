"use client";

import React, { useEffect, useState, useRef, useMemo } from "react";
import Chart from "chart.js/auto";
import { getReferenceDate } from '@/lib/constant';
import apiClient from "@/lib/apiClient";
import { useDashboardStore } from "@/store/dashboardStore";
import { fmt, fmtN, pctN, chartDefaults, fetchPeriodData, aggregateResults, FunnelArrow } from "./shared";
import { InsightsSection } from "./InsightsSection";

export default function ZoneAsmTab({ period }: { period: string }) {
  const [isZoneAsmLoading, setIsZoneAsmLoading] = useState(true);
  const [isFunnelLoading, setIsFunnelLoading] = useState(true);
  const [isTableLoading, setIsTableLoading] = useState(true);
  const [isInsightsLoading, setIsInsightsLoading] = useState(true);

  const [rawZonewiseData, setRawZonewiseData] = useState<any[]>([]);
  const [rawSalesManagerwiseData, setRawSalesManagerwiseData] = useState<any[]>([]);
  const [zoneTrendData, setZoneTrendData] = useState<any[]>([]);
  const [selectedZone, setSelectedZone] = useState<string>("");
  const [insightsData, setInsightsData] = useState<any>(null);

  const zoneTrendChartRef = useRef<HTMLCanvasElement>(null);
  const zoneTrendChartInstance = useRef<Chart | null>(null);

  const { cache, setCache } = useDashboardStore();

  useEffect(() => {
    let active = true;

    const fetchData = async () => {
      const cacheKey = `${period}_ZoneAsm`;
      if (cache[cacheKey]) {
        setRawZonewiseData(cache[cacheKey].rawZonewiseData);
        setRawSalesManagerwiseData(cache[cacheKey].rawSalesManagerwiseData);
        setZoneTrendData(cache[cacheKey].zoneTrendData);
        setIsZoneAsmLoading(false);
        setIsTableLoading(false);
        setIsFunnelLoading(false);
        if (cache[cacheKey].rawZonewiseData && cache[cacheKey].rawZonewiseData.length > 0 && !selectedZone) {
          const firstMgr = cache[cacheKey].rawZonewiseData.find((d: any) => d.zhmanager && d.zhmanager.trim() !== '')?.zhmanager || cache[cacheKey].rawZonewiseData[0].zhmanager;
          if (firstMgr) setSelectedZone(firstMgr);
        }
        return;
      }

      setIsZoneAsmLoading(true);
      setIsTableLoading(true);
      setIsFunnelLoading(true);

      try {
        const [zoneResp, smResp] = await Promise.all([
          fetchPeriodData(period, '/api/leads/funnel/zonewiseData'),
          fetchPeriodData(period, '/api/leads/funnel/salesmanagerwiseData')
        ]);
        
        let trend = zoneResp.trendData.map(t => ({ label: t.label, raw: t.data }));
        
        const aggZone = aggregateResults(zoneResp.trendData, 'zhmanager', ['total_leads', 'attended_leads', 'attended', 'tr_scheduled', 'tr_completed', 'bookings', 'retail', 'won']);
        const aggSm = aggregateResults(smResp.trendData, 'regionalsalesmanager', ['total_leads', 'attended_leads', 'tr_scheduled', 'tr_completed', 'bookings', 'retail']);

        if (active) {
          setRawZonewiseData(aggZone);
          setRawSalesManagerwiseData(aggSm);
          setZoneTrendData(trend);
          
          if (aggZone && aggZone.length > 0 && !selectedZone) {
            const firstMgr = aggZone.find((d: any) => d.zhmanager && d.zhmanager.trim() !== '')?.zhmanager || aggZone[0].zhmanager;
            if (firstMgr) setSelectedZone(firstMgr);
          }
          
          setIsFunnelLoading(false);
          setIsZoneAsmLoading(false);
          setIsTableLoading(false);

          setCache(cacheKey, { rawZonewiseData: aggZone, rawSalesManagerwiseData: aggSm, zoneTrendData: trend });
        }
      } catch (err) {
        console.error("Error fetching zonewise data", err);
        if (active) {
          setIsFunnelLoading(false); setIsZoneAsmLoading(false); setIsTableLoading(false);
        }
      }
    };

    fetchData();
    return () => { active = false; };
  }, [period]);

  useEffect(() => {
    let active = true;
    const fetchInsights = async () => {
      const insightsKey = `insights_3_${getReferenceDate()}`;
      if (cache[insightsKey]) {
        setInsightsData(cache[insightsKey]);
        setIsInsightsLoading(false);
        return;
      }

      setIsInsightsLoading(true);
      try {
        const iRes = await apiClient.get(`/api/leads/insights?analysis_date=${getReferenceDate()}&page_no=3`);
        if (active && iRes.data) {
          const insData = iRes.data;
          setInsightsData(insData);
          setCache(insightsKey, insData);
        }
      } catch (err) {
        console.error("Error fetching insights for ZoneAsmTab", err);
      } finally {
        if (active) setIsInsightsLoading(false);
      }
    };

    fetchInsights();
    return () => { active = false; };
  }, [period]);


  const zoneList = useMemo(() => {
    const managers = new Set<string>();
    (rawZonewiseData || []).forEach(d => {
      if (d && d.zhmanager && d.zhmanager.trim() !== '') {
        managers.add(d.zhmanager);
      }
    });
    return Array.from(managers).sort();
  }, [rawZonewiseData]);

  const allManagersStats = useMemo(() => {
    const stats: Record<string, any> = {};
    (rawZonewiseData || []).forEach(d => {
      if (!d) return;
      const mgr = d.zhmanager || 'Unassigned';
      if (!stats[mgr]) {
        stats[mgr] = { total_leads: 0, retail: 0, attended_leads: 0, tr_scheduled: 0, tr_completed: 0, bookings: 0 };
      }
      stats[mgr].total_leads += parseInt(d.total_leads) || 0;
      stats[mgr].retail += parseInt(d.retail || d.won) || 0;
      stats[mgr].attended_leads += parseInt(d.attended_leads || d.attended) || 0;
      stats[mgr].tr_scheduled += parseInt(d.tr_scheduled) || 0;
      stats[mgr].tr_completed += parseInt(d.tr_completed) || 0;
      stats[mgr].bookings += parseInt(d.bookings) || 0;
    });
    return stats;
  }, [rawZonewiseData]);

  const selectedZoneData = useMemo(() => {
    if (!selectedZone) return null;
    const filtered = (rawZonewiseData || []).filter(d => d && d.zhmanager === selectedZone);

    const agg = filtered.reduce((acc, curr) => ({
      total_leads: acc.total_leads + (parseInt(curr.total_leads) || 0),
      attended_leads: acc.attended_leads + (parseInt(curr.attended_leads || curr.attended) || 0),
      tr_scheduled: acc.tr_scheduled + (parseInt(curr.tr_scheduled) || 0),
      tr_completed: acc.tr_completed + (parseInt(curr.tr_completed) || 0),
      bookings: acc.bookings + (parseInt(curr.bookings) || 0),
      retail: acc.retail + (parseInt(curr.retail || curr.won) || 0),
    }), { total_leads: 0, attended_leads: 0, tr_scheduled: 0, tr_completed: 0, bookings: 0, retail: 0 });
    
    const salesManagers = (rawSalesManagerwiseData || [])
      .filter(d => d && d.zhmanager === selectedZone)
      .map(d => ({
        name: d.regionalsalesmanager || 'Unknown',
        total_leads: parseInt(d.total_leads) || 0,
        attended_leads: parseInt(d.attended_leads) || 0,
        tr_scheduled: parseInt(d.tr_scheduled) || 0,
        tr_completed: parseInt(d.tr_completed) || 0,
        bookings: parseInt(d.bookings) || 0,
        retail: parseInt(d.retail) || 0,
      }))
      .sort((a, b) => b.retail - a.retail);

    return { agg, salesManagers };
  }, [rawZonewiseData, rawSalesManagerwiseData, selectedZone]);

  const processedZoneTrend = useMemo(() => {
    if (!selectedZone || !zoneTrendData || zoneTrendData.length === 0) return [];
    
    return zoneTrendData.map(m => {
        if (!m || !m.raw) return { label: m?.label || 'Unknown', leads: 0, retail: 0 };
        const filtered = m.raw.filter((d: any) => d && d.zhmanager === selectedZone);
        const agg = filtered.reduce((acc: any, curr: any) => ({
            total_leads: acc.total_leads + (parseInt(curr.total_leads) || 0),
            retail: acc.retail + (parseInt(curr.retail || curr.won) || 0),
        }), { total_leads: 0, retail: 0 });
        return { label: m.label, leads: agg.total_leads, retail: agg.retail };
    });
  }, [zoneTrendData, selectedZone]);

  useEffect(() => {
    if (processedZoneTrend.length === 0 || !zoneTrendChartRef.current) return;

    if (zoneTrendChartInstance.current) zoneTrendChartInstance.current.destroy();

    zoneTrendChartInstance.current = new Chart(zoneTrendChartRef.current, {
      type: 'bar',
      data: {
        labels: processedZoneTrend.map(m => m.label),
        datasets: [
          { 
            label: 'Leads', 
            data: processedZoneTrend.map(m => m.leads), 
            backgroundColor: 'rgba(0,229,160,0.15)',
            borderColor: '#00E5A0', 
            borderWidth: 1.5, 
            borderRadius: 4, 
            order: 2 
          },
          { 
            label: 'Retail', 
            data: processedZoneTrend.map(m => m.retail), 
            type: 'line', 
            borderColor: '#00E5A0', 
            backgroundColor: 'rgba(0,229,160,0.1)', 
            tension: 0.4, 
            pointRadius: 4, 
            pointBackgroundColor: '#00E5A0',
            fill: false, 
            order: 1 
          },
        ]
      },
      options: {
        ...chartDefaults,
        plugins: {
            ...chartDefaults.plugins,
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
            ticks: { 
                color: '#888899', 
                font: { family: 'Space Mono', size: 10 },
                callback: (val: any) => val >= 1000 ? (val/1000).toFixed(1)+'K' : val
            }
          }
        }
      } as any
    });
  }, [processedZoneTrend]);

  const stages = [
    {key:'totalLeads', label:'Total\nLeads', color:'#4D9EFF'},
    {key:'attended', label:'Leads\nAttended', color:'#9B6FFF'},
    {key:'tr_scheduled', label:'TR\nScheduled', color:'#FFB547'},
    {key:'tr_completed', label:'TR\nCompleted', color:'#FF6B35'},
    {key:'bookings', label:'Booking\nDone', color:'#E8001D'},
    {key:'retail', label:'Retail\n/ Won', color:'#00E5A0'},
  ] as const;

  const pctBadge = (v: number) => {
    const cls = v >= 70 ? 'good' : v >= 40 ? 'warn' : 'bad';
    return <span className={`kpi-pct ${cls}`}>{v.toFixed(1)}%</span>;
  };

  const convBadge = (v: number) => {
    const cls = v >= 3 ? 'good' : v >= 1.5 ? 'warn' : 'bad';
    return <span className={`kpi-pct ${cls}`}>{v.toFixed(2)}%</span>;
  };

  return (
    <div className="panel active" id="tab-zone">
      <div className="zone-pills" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '20px' }}>
        {zoneList.map(z => (
          <div 
            key={z} 
            className={`zone-pill ${selectedZone === z ? 'active' : ''}`} 
            onClick={() => setSelectedZone(z)}
            style={{
              padding: '6px 16px', borderRadius: '20px', 
              borderWidth: '1px', borderStyle: 'solid', borderColor: 'var(--border)', 
              background: 'var(--card)', color: 'var(--muted)',
              fontSize: '12px', fontFamily: 'Barlow Condensed, sans-serif', fontWeight: 600, letterSpacing: '0.5px', cursor: 'pointer', transition: 'all 0.2s',
              ...(selectedZone === z ? { background: 'var(--red)', color: 'white', borderColor: 'var(--red)', boxShadow: '0 0 12px var(--red-glow)' } : {})
            }}
          >
            {z}
          </div>
        ))}
      </div>

      <div className="zone-header-row" style={{ display: 'grid', gap: '16px', marginBottom: '24px' }}>
        {zoneList.map(z => {
          const d = allManagersStats[z] || { total_leads: 0, retail: 0 };
          const conv = pctN(d.retail, d.total_leads);
          const isSelected = selectedZone === z;
          const zColor = isSelected ? 'var(--red)' : 'var(--blue)';
          return (
            <div 
              key={'stat-'+z} 
              className="zone-stat-card" 
              onClick={() => setSelectedZone(z)}
              style={{
                background: isSelected ? 'var(--card2)' : 'var(--card)', 
                borderWidth: '1px', borderStyle: 'solid', borderColor: 'var(--border)',
                borderRadius: '10px', padding: '16px 20px',
                display: 'flex', flexDirection: 'column', gap: '4px', borderLeft: `3px solid ${zColor}`, cursor: 'pointer',
                transition: 'all 0.2s', transform: isSelected ? 'translateY(-2px)' : 'none'
              }}
            >
              <div className="zone-stat-name" style={{ fontFamily: 'Barlow Condensed, sans-serif', fontSize: '14px', fontWeight: 700, letterSpacing: '1px', color: zColor }}>{z}</div>
              <div className="zone-stat-leads" style={{ fontFamily: 'Space Mono, monospace', fontSize: '24px', fontWeight: 700, color: 'var(--text)' }}>{fmtN(d.total_leads)}</div>
              <div className="zone-stat-meta" style={{ fontSize: '11px', color: 'var(--muted)' }}>Retail: {fmtN(d.retail)} | Conv: {conv.toFixed(1)}%</div>
            </div>
          );
        })}
      </div>

      <div className="grid-2">
        <div className="funnel-section" style={{ marginBottom: 0 }}>
          <div className="section-header">
            <div className="section-title">{selectedZone || 'Zone'} — Funnel</div>
            <div className="section-tag">SELECTED ZONE</div>
          </div>
          {isFunnelLoading ? (
            <div className="skeleton skeleton-funnel"></div>
          ) : (
            <div id="zone-funnel-viz">
              <div className="funnel-steps">
                {stages.map((s, i) => {
                  const keyMap: any = {
                    totalLeads: 'total_leads', attended: 'attended_leads', tr_scheduled: 'tr_scheduled', 
                    tr_completed: 'tr_completed', bookings: 'bookings', retail: 'retail'
                  };
                  const val = selectedZoneData?.agg[keyMap[s.key]] || 0;
                  const total = selectedZoneData?.agg.total_leads || 1;
                  const pctOfTotal = pctN(val, total);
                  const prevFKey = i > 0 ? keyMap[stages[i-1].key] : null;
                  const prevVal = i > 0 ? (selectedZoneData?.agg[prevFKey] || 1) : 1;
                  const pctOfPrev = i > 0 ? pctN(val, prevVal) : 100;

                  return (
                    <div className="funnel-step" key={'zf-'+s.key}>
                      <div className="funnel-bar-wrapper">
                        <div className="funnel-label" dangerouslySetInnerHTML={{__html: s.label.replace('\n','<br>')}}></div>
                        <div className="funnel-bar-container" style={{ width: '100%', position: 'relative', display: 'flex', justifyContent: 'center' }}>
                          <div className="funnel-bar" style={{ background: s.color+'15', border: `1px solid ${s.color}44`, height: '60px', width: '100%', borderRadius: '8px' }}>
                            <div className="funnel-count" style={{ color: s.color, fontSize: '18px' }}>{fmt(val)}</div>
                            <div className="funnel-pct" style={{ fontSize: '10px' }}>{pctOfTotal.toFixed(1)}%</div>
                          </div>
                          {i < stages.length - 1 && i !== 2 && (
                            <FunnelArrow direction="right" />
                          )}

                        </div>

                        <div className="funnel-conv" style={{ marginTop: '10px' }}>{i > 0 ? `conv: ${pctOfPrev.toFixed(1)}%` : 'Base'}</div>

                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        {isZoneAsmLoading ? (
          <div className="skeleton skeleton-chart"></div>
        ) : (
          <div className="chart-card">
            <div className="section-header">
              <div className="section-title">{selectedZone} — {(period === 'Current Month' || period === 'Last Month') ? 'Week-wise' : 'Monthly'} Trend</div>
            </div>
            <canvas ref={zoneTrendChartRef}></canvas>
          </div>
        )}
      </div>

      {isTableLoading ? (
        <div className="skeleton skeleton-table" style={{ marginTop: '20px' }}></div>
      ) : (
        <div className="table-card" style={{ marginTop: '20px' }}>
          <div className="table-header">
            <div className="section-title">RSM / ASM Performance</div>
            <div className="section-tag">{(selectedZone || '').toUpperCase()} BREAKDOWN</div>
          </div>
          <div className="scrollable" style={{ maxHeight: '380px', overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>RSM / ASM Name</th>
                  <th className="num">Total Leads</th>
                  <th className="num">Attended</th>
                  <th className="num">TR Sched.</th>
                  <th className="num">TR Done</th>
                  <th className="num">Bookings</th>
                  <th className="num">Retail</th>
                  <th className="num">Attend%</th>
                  <th className="num">TR Conv%</th>
                  <th className="num">L→R%</th>
                </tr>
              </thead>
              <tbody>
                {selectedZoneData?.salesManagers.map((r, i) => {
                  const conv = pctN(r.retail, r.total_leads);
                  const attendRate = pctN(r.attended_leads, r.total_leads);
                  const trConv = pctN(r.tr_completed, r.tr_scheduled);
                  return (
                    <tr key={r.name}>
                      <td><span className={`rank ${i===0?'rank-1':i===1?'rank-2':i===2?'rank-3':'rank-n'}`}>{i+1}</span></td>
                      <td><strong>{r.name}</strong></td>
                      <td className="num">{fmtN(r.total_leads)}</td>
                      <td className="num">{fmtN(r.attended_leads)}</td>
                      <td className="num">{fmtN(r.tr_scheduled)}</td>
                      <td className="num">{fmtN(r.tr_completed)}</td>
                      <td className="num">{fmtN(r.bookings)}</td>
                      <td className="num"><strong style={{ color: 'var(--green)' }}>{fmtN(r.retail)}</strong></td>
                      <td className="num">{pctBadge(attendRate)}</td>
                      <td className="num">{pctBadge(trConv)}</td>
                      <td className="num">{convBadge(conv)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <InsightsSection insightsData={insightsData} isInsightsLoading={isInsightsLoading} period={period} />
    </div>
  );
}
