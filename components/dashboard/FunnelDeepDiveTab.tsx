"use client";

import React, { useEffect, useState, useRef, useMemo } from "react";
import Chart from "chart.js/auto";
import { getDateRange, getReferenceDate } from '@/lib/constant';
import apiClient from "@/lib/apiClient";
import { useDashboardStore } from "@/store/dashboardStore";
import { fmt, fmtN, pctN, chartDefaults, MultiSelectDropdown, fetchPeriodData, FunnelArrow } from "./shared";
import { InsightsSection } from "./InsightsSection";

export default function FunnelDeepDiveTab({ period }: { period: string }) {
  const [isFunnelLoading, setIsFunnelLoading] = useState(true);
  const [isTableLoading, setIsTableLoading] = useState(true);
  const [isInsightsLoading, setIsInsightsLoading] = useState(true);

  const [rawZonewiseData, setRawZonewiseData] = useState<any[]>([]);
  const [rawSalesManagerwiseData, setRawSalesManagerwiseData] = useState<any[]>([]);
  const [insightsData, setInsightsData] = useState<any>(null);

  const [draftManagers, setDraftManagers] = useState<string[]>([]);
  const [draftRegions, setDraftRegions] = useState<string[]>([]);
  const [draftModels, setDraftModels] = useState<string[]>([]);
  
  const [appliedManagers, setAppliedManagers] = useState<string[]>([]);
  const [appliedRegions, setAppliedRegions] = useState<string[]>([]);
  const [appliedModels, setAppliedModels] = useState<string[]>([]);

  const stageTrendChartRef = useRef<HTMLCanvasElement>(null);
  const stageTrendChartInstance = useRef<Chart | null>(null);
  const convRateChartRef = useRef<HTMLCanvasElement>(null);
  const convRateChartInstance = useRef<Chart | null>(null);

  const { cache, setCache } = useDashboardStore();

  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      const cacheKey = `${period}_FunnelDeepDive`;
      if (cache[cacheKey]) {
        setRawZonewiseData(cache[cacheKey].rawZonewiseData);
        setRawSalesManagerwiseData(cache[cacheKey].rawSalesManagerwiseData);
        setIsFunnelLoading(false);
        setIsTableLoading(false);
        return;
      }

      setIsFunnelLoading(true);
      setIsTableLoading(true);

      const { startDate, endDate } = getDateRange(period);

      try {
        const [zoneResp, smResp] = await Promise.all([
          fetchPeriodData(period, '/api/leads/funnel/zonewiseData'),
          fetchPeriodData(period, '/api/leads/funnel/salesmanagerwiseData')
        ]);

        if (active) {
          const rawZone = zoneResp.trendData.flatMap(t => Array.isArray(t.data) ? t.data : []);
          setRawZonewiseData(rawZone);
          setIsFunnelLoading(false);

          const rawSm = smResp.trendData.flatMap(t => Array.isArray(t.data) ? t.data : []);
          setRawSalesManagerwiseData(rawSm);
          setIsTableLoading(false);

          setCache(cacheKey, { rawZonewiseData: rawZone, rawSalesManagerwiseData: rawSm });
        }
      } catch (err) {
        console.error("Error fetching funnel deep-dive data:", err);
        if (active) { setIsFunnelLoading(false); setIsTableLoading(false); }
      }
    };

    fetchData();
    return () => { active = false; };
  }, [period]);

  useEffect(() => {
    let active = true;
    const fetchInsights = async () => {
      const insightsKey = `insights_2_${getReferenceDate()}`;
      if (cache[insightsKey]) {
        setInsightsData(cache[insightsKey]);
        setIsInsightsLoading(false);
        return;
      }

      setIsInsightsLoading(true);
      try {
        const iRes = await apiClient.get(`/api/leads/insights?analysis_date=${getReferenceDate()}&page_no=2`);
        if (active && iRes.data) {
          const insData = iRes.data;
          setInsightsData(insData);
          setCache(insightsKey, insData);
        }
      } catch (err) {
        console.error("Error fetching insights for FunnelDeepDive", err);
      } finally {
        if (active) setIsInsightsLoading(false);
      }
    };

    fetchInsights();
    return () => { active = false; };
  }, [period]);

  const stages = [
    {key:'totalLeads', label:'Total\nLeads', color:'#4D9EFF'},
    {key:'attended', label:'Leads\nAttended', color:'#9B6FFF'},
    {key:'tr_scheduled', label:'TR\nScheduled', color:'#FFB547'},
    {key:'tr_completed', label:'TR\nCompleted', color:'#FF6B35'},
    {key:'bookings', label:'Booking\nDone', color:'#E8001D'},
    {key:'retail', label:'Retail\n/ Won', color:'#00E5A0'},
  ] as const;

  const availableManagers = useMemo(() => {
    const set = new Set<string>();
    rawZonewiseData.forEach(d => { 
      const mgr = (d.zhmanager && d.zhmanager.trim() !== '') ? d.zhmanager : 'Unassigned';
      set.add(mgr);
    });
    return Array.from(set).sort();
  }, [rawZonewiseData]);

  const availableRegions = useMemo(() => {
    const set = new Set<string>();
    rawZonewiseData.forEach(d => { 
      const mgr = (d.zhmanager && d.zhmanager.trim() !== '') ? d.zhmanager : 'Unassigned';
      if (draftManagers.length > 0 && !draftManagers.includes(mgr)) return;
      const reg = (d.region && d.region.trim() !== '') ? d.region : 'Unassigned';
      set.add(reg); 
    });
    return Array.from(set).sort();
  }, [rawZonewiseData, draftManagers]);

  const availableModels = useMemo(() => {
    const set = new Set<string>();
    rawZonewiseData.forEach(d => { 
      const mgr = (d.zhmanager && d.zhmanager.trim() !== '') ? d.zhmanager : 'Unassigned';
      if (draftManagers.length > 0 && !draftManagers.includes(mgr)) return;
      const reg = (d.region && d.region.trim() !== '') ? d.region : 'Unassigned';
      if (draftRegions.length > 0 && !draftRegions.includes(reg)) return;
      const mod = (d.model && d.model.trim() !== '') ? d.model : 'Unknown';
      set.add(mod); 
    });
    return Array.from(set).sort();
  }, [rawZonewiseData, draftManagers, draftRegions]);

  const funnelModels = useMemo(() => {
    let filtered = rawZonewiseData.map(d => ({
      ...d,
      zhmanager: (d.zhmanager && d.zhmanager.trim() !== '') ? d.zhmanager : 'Unassigned',
      region: (d.region && d.region.trim() !== '') ? d.region : 'Unassigned',
      model: (d.model && d.model.trim() !== '') ? d.model : 'Unknown'
    }));
    
    if (appliedManagers.length > 0) {
      filtered = filtered.filter(d => appliedManagers.includes(d.zhmanager));
    }
    if (appliedRegions.length > 0) {
      filtered = filtered.filter(d => appliedRegions.includes(d.region));
    }
    if (appliedModels.length > 0) {
      filtered = filtered.filter(d => appliedModels.includes(d.model));
    }
    
    const aggregated: Record<string, any> = {};
    filtered.forEach(d => {
      const m = d.model;
      if (!aggregated[m]) {
        aggregated[m] = {
          model: m, total_leads: 0, attended_leads: 0, 
          tr_scheduled: 0, tr_completed: 0, bookings: 0, retail: 0
        };
      }
      aggregated[m].total_leads += parseInt(d.total_leads) || 0;
      aggregated[m].attended_leads += parseInt(d.attended_leads || d.attended) || 0;
      aggregated[m].tr_scheduled += parseInt(d.tr_scheduled) || 0;
      aggregated[m].tr_completed += parseInt(d.tr_completed) || 0;
      aggregated[m].bookings += parseInt(d.bookings) || 0;
      aggregated[m].retail += parseInt(d.retail || d.won) || 0;
    });
    
    return Object.values(aggregated).sort((a: any, b: any) => b.total_leads - a.total_leads);
  }, [rawZonewiseData, appliedManagers, appliedRegions, appliedModels]);

  const funnelAggData = useMemo(() => {
    return funnelModels.reduce((acc: any, curr: any) => ({
      total_leads: acc.total_leads + curr.total_leads,
      attended_leads: acc.attended_leads + curr.attended_leads,
      tr_scheduled: acc.tr_scheduled + curr.tr_scheduled,
      tr_completed: acc.tr_completed + curr.tr_completed,
      bookings: acc.bookings + curr.bookings,
      retail: acc.retail + curr.retail,
    }), {
      total_leads: 0, attended_leads: 0, tr_scheduled: 0, tr_completed: 0, bookings: 0, retail: 0
    });
  }, [funnelModels]);

  useEffect(() => {
    if (stageTrendChartRef.current && funnelModels.length > 0) {
      if (stageTrendChartInstance.current) stageTrendChartInstance.current.destroy();
      
      const labels = funnelModels.map((m: any) => m.model);
      stageTrendChartInstance.current = new Chart(stageTrendChartRef.current, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {label: 'Leads', data: funnelModels.map((m: any) => m.total_leads), backgroundColor: '#4D9EFF44', borderColor: '#4D9EFF', borderWidth: 1},
            {label: 'Attended', data: funnelModels.map((m: any) => m.attended_leads), backgroundColor: '#9B6FFF44', borderColor: '#9B6FFF', borderWidth: 1},
            {label: 'TR Sched', data: funnelModels.map((m: any) => m.tr_scheduled), backgroundColor: '#FFB54744', borderColor: '#FFB547', borderWidth: 1},
            {label: 'TR Done', data: funnelModels.map((m: any) => m.tr_completed), backgroundColor: '#FF6B3544', borderColor: '#FF6B35', borderWidth: 1},
            {label: 'Booking', data: funnelModels.map((m: any) => m.bookings), backgroundColor: '#E8001D44', borderColor: '#E8001D', borderWidth: 1},
            {label: 'Retail', data: funnelModels.map((m: any) => m.retail), backgroundColor: '#00E5A044', borderColor: '#00E5A0', borderWidth: 1},
          ]
        },
        options: chartDefaults as any
      });
    }
    
    if (convRateChartRef.current && funnelModels.length > 0) {
      if (convRateChartInstance.current) convRateChartInstance.current.destroy();
      
      const convRates = funnelModels.map((m: any) => ({
        att: pctN(m.attended_leads, m.total_leads),
        trS: pctN(m.tr_scheduled, m.attended_leads),
        trC: pctN(m.tr_completed, m.tr_scheduled),
        bkn: pctN(m.bookings, m.tr_completed),
        ret: pctN(m.retail, m.bookings),
      }));
      
      convRateChartInstance.current = new Chart(convRateChartRef.current, {
        type: 'bar',
        data: {
          labels: funnelModels.map((m: any) => m.model),
          datasets: [
            {label: 'Attend%', data: convRates.map(r => r.att), backgroundColor: '#9B6FFF44', borderColor: '#9B6FFF', borderWidth: 1},
            {label: 'TRSched%', data: convRates.map(r => r.trS), backgroundColor: '#FFB54744', borderColor: '#FFB547', borderWidth: 1},
            {label: 'TRDone%', data: convRates.map(r => r.trC), backgroundColor: '#FF6B3544', borderColor: '#FF6B35', borderWidth: 1},
            {label: 'Bkng%', data: convRates.map(r => r.bkn), backgroundColor: '#E8001D44', borderColor: '#E8001D', borderWidth: 1},
          ]
        },
        options: {
          ...chartDefaults,
          scales: {
            ...chartDefaults.scales,
            y: { ...(chartDefaults.scales?.y || {}), title: { display: true, text: '%', color: '#888' }}
          }
        } as any
      });
    }
  }, [funnelModels]);

  const pctBadge = (v: number) => {
    const cls = v >= 70 ? 'good' : v >= 40 ? 'warn' : 'bad';
    return <span className={`kpi-pct ${cls}`}>{v.toFixed(1)}%</span>;
  };

  const convBadge = (v: number) => {
    const cls = v >= 3 ? 'good' : v >= 1.5 ? 'warn' : 'bad';
    return <span className={`kpi-pct ${cls}`}>{v.toFixed(2)}%</span>;
  };

  return (
    <div className="panel active" id="tab-funnel">
      <div className="filter-row" style={{ display: 'flex', gap: '20px', marginBottom: '32px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <MultiSelectDropdown title="Managers" options={availableManagers} selected={draftManagers} onChange={setDraftManagers} />
        <MultiSelectDropdown title="Regions" options={availableRegions} selected={draftRegions} onChange={setDraftRegions} />
        <MultiSelectDropdown title="Models" options={availableModels} selected={draftModels} onChange={setDraftModels} />
        
        <div style={{ display: 'flex', alignItems: 'flex-end', height: '62px' }}>
          <button 
            onClick={() => {
              setAppliedManagers(draftManagers);
              setAppliedRegions(draftRegions);
              setAppliedModels(draftModels);
            }}
            style={{ 
              background: 'var(--red)', color: 'white', border: 'none', padding: '12px 32px', 
              borderRadius: '6px', fontFamily: 'Barlow Condensed, sans-serif', fontSize: '16px', 
              fontWeight: 700, letterSpacing: '1px', cursor: 'pointer', 
              boxShadow: '0 4px 16px var(--red-glow)', transition: 'all 0.2s',
              marginTop: 'auto'
            }}
            onMouseOver={(e) => e.currentTarget.style.filter = 'brightness(1.2)'}
            onMouseOut={(e) => e.currentTarget.style.filter = 'none'}
          >
            SEARCH
          </button>
        </div>
      </div>

      <div className="funnel-section">
        <div className="section-header">
          <div className="section-title">Stage-by-Stage Funnel</div>
          <div className="section-tag">CONVERSION WATERFALL</div>
        </div>
        {isFunnelLoading ? (
          <div className="skeleton skeleton-funnel"></div>
        ) : (
          <div id="deep-funnel">
            <div className="funnel-steps">
              {stages.map((s, i) => {
                const keyMap: any = {
                  totalLeads: 'total_leads', attended: 'attended_leads', tr_scheduled: 'tr_scheduled', 
                  tr_completed: 'tr_completed', bookings: 'bookings', retail: 'retail'
                };
                const fKey = keyMap[s.key];
                const val = funnelAggData[fKey] || 0;
                const total = funnelAggData.total_leads || 1;
                const pctOfTotal = pctN(val, total);
                
                const prevFKey = i > 0 ? keyMap[stages[i-1].key] : null;
                const prevVal = i > 0 ? (funnelAggData[prevFKey] || 1) : 1;
                const pctOfPrev = i > 0 ? pctN(val, prevVal) : 100;
                
                const safeRatio = total > 0 ? Math.min(1, Math.max(0, val / total)) : 0;
                const barH = Math.max(50, Math.round(80 * safeRatio + 40));
                
                return (
                  <div className="funnel-step" key={'fd-'+s.key} style={{ flex: 1, position: 'relative' }}>
                    <div className="funnel-bar-wrapper" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <div className="funnel-label" style={{ fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.5px', fontFamily: 'Space Mono, monospace', textAlign: 'center', marginBottom: '10px', lineHeight: 1.4 }} dangerouslySetInnerHTML={{__html: s.label.replace('\n','<br>')}}></div>
                      <div className="funnel-bar-container" style={{ width: '100%', position: 'relative', display: 'flex', justifyContent: 'center' }}>
                        <div className="funnel-bar" style={{ background: s.color+'18', border: `1px solid ${s.color}55`, height: `${barH}px`, width: '80%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', borderRadius: '6px', minHeight: '60px', transition: 'all 0.3s', cursor: 'default', position: 'relative' }}>
                          <div className="funnel-count" style={{ color: s.color, fontFamily: 'Barlow Condensed, sans-serif', fontSize: '22px', fontWeight: 700 }}>{fmt(val)}</div>
                          <div className="funnel-pct" style={{ color: s.color+'99', fontSize: '11px', fontFamily: 'Space Mono, monospace' }}>{pctOfTotal.toFixed(1)}%</div>
                        </div>
                        {i < stages.length - 1 && i !== 2 && (
                          <FunnelArrow direction="right" />
                        )}


                      </div>
                      <div className="funnel-conv" style={{ fontSize: '10px', color: 'var(--muted)', textAlign: 'center', marginTop: '12px', fontFamily: 'Space Mono, monospace' }}>
                        {i > 0 ? `conv: ${pctOfPrev.toFixed(1)}%` : 'Base'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="grid-2">
        {isFunnelLoading ? (
          <div className="skeleton skeleton-chart"></div>
        ) : (
          <div className="chart-card">
            <div className="section-header">
              <div className="section-title">Model Funnel by Stage</div>
            </div>
            <canvas ref={stageTrendChartRef} style={{ maxHeight: '300px' }}></canvas>
          </div>
        )}
        {isFunnelLoading ? (
          <div className="skeleton skeleton-chart"></div>
        ) : (
          <div className="chart-card">
            <div className="section-header">
              <div className="section-title">Conversion Rates Across Models</div>
            </div>
            <canvas ref={convRateChartRef} style={{ maxHeight: '300px' }}></canvas>
          </div>
        )}
      </div>
      
      {isTableLoading ? (
        <div className="skeleton skeleton-table" style={{ marginTop: '28px' }}></div>
      ) : (
        <div className="table-card" style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', overflow: 'hidden', marginTop: '28px' }}>
          <div className="table-header" style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="section-title">Model-wise Funnel Detail</div>
            <div className="section-tag" style={{ fontFamily: 'Space Mono, monospace', fontSize: '10px', color: 'var(--red)', background: 'var(--red-dim)', padding: '3px 10px', borderRadius: '4px', letterSpacing: '1px' }}>MODEL BREAKDOWN</div>
          </div>
          <div className="scrollable" style={{ maxHeight: '380px', overflowY: 'auto' }}>
            <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ padding: '10px 16px', textAlign: 'left', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>#</th>
                  <th style={{ padding: '10px 16px', textAlign: 'left', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>Model</th>
                  <th className="num" style={{ textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>Leads</th>
                  <th className="num" style={{ textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>Attended</th>
                  <th className="num" style={{ textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>TR Sched</th>
                  <th className="num" style={{ textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>TR Done</th>
                  <th className="num" style={{ textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>Booking</th>
                  <th className="num" style={{ textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>Retail</th>
                  <th className="num" style={{ textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>Attend%</th>
                  <th className="num" style={{ textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>TR Conv%</th>
                  <th className="num" style={{ textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>L→R%</th>
                </tr>
              </thead>
              <tbody>
                {funnelModels.map((m: any, i: number) => {
                  const conv = pctN(m.retail, m.total_leads);
                  const attendRate = pctN(m.attended_leads, m.total_leads);
                  const trConv = pctN(m.tr_completed, m.tr_scheduled);
                  const rankClass = i===0?'rank-1':i===1?'rank-2':i===2?'rank-3':'rank-n';
                  return (
                    <tr key={m.model} style={{ ':hover': { background: 'var(--card2)' } } as any}>
                      <td style={{ padding: '11px 16px', fontSize: '13px', borderBottom: '1px solid var(--border)', fontFamily: 'Barlow, sans-serif' }}>
                        <span className={`rank ${rankClass}`} style={{ 
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '22px', height: '22px', borderRadius: '50%', 
                          fontSize: '11px', fontWeight: 700, fontFamily: 'Space Mono, monospace',
                          ...(i===0 ? {background: 'var(--amber)', color: 'var(--dark)'} : 
                              i===1 ? {background: 'var(--muted)', color: 'var(--dark)'} : 
                              i===2 ? {background: '#cd7f32', color: 'var(--dark)'} : 
                              {background: 'var(--card2)', color: 'var(--muted)'})
                        }}>{i+1}</span>
                      </td>
                      <td style={{ padding: '11px 16px', fontSize: '13px', borderBottom: '1px solid var(--border)', fontFamily: 'Barlow, sans-serif' }}><strong>{m.model}</strong></td>
                      <td className="num" style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px', borderBottom: '1px solid var(--border)' }}>{fmtN(m.total_leads)}</td>
                      <td className="num" style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px', borderBottom: '1px solid var(--border)' }}>{fmtN(m.attended_leads)}</td>
                      <td className="num" style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px', borderBottom: '1px solid var(--border)' }}>{fmtN(m.tr_scheduled)}</td>
                      <td className="num" style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px', borderBottom: '1px solid var(--border)' }}>{fmtN(m.tr_completed)}</td>
                      <td className="num" style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px', borderBottom: '1px solid var(--border)' }}>{fmtN(m.bookings)}</td>
                      <td className="num" style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px', borderBottom: '1px solid var(--border)' }}><strong style={{ color: '#00E5A0' }}>{fmtN(m.retail)}</strong></td>
                      <td className="num" style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px', borderBottom: '1px solid var(--border)' }}>{pctBadge(attendRate)}</td>
                      <td className="num" style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px', borderBottom: '1px solid var(--border)' }}>{pctBadge(trConv)}</td>
                      <td className="num" style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px', borderBottom: '1px solid var(--border)' }}>{convBadge(conv)}</td>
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
