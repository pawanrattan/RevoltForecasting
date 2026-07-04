"use client";

import React, { useEffect, useState, useRef, useMemo } from "react";
import Chart from "chart.js/auto";
import { getDateRange, getReferenceDate } from '@/lib/constant';
import apiClient from "@/lib/apiClient";
import { useDashboardStore } from "@/store/dashboardStore";
import { fmtN, chartDefaults, fetchPeriodData } from "./shared";
import { InsightsSection } from "./InsightsSection";

export default function StateAnalysisTab({ period }: { period: string }) {
  const [isStateLoading, setIsStateLoading] = useState(true);
  const [isInsightsLoading, setIsInsightsLoading] = useState(true);

  const [rawStatewiseData, setRawStatewiseData] = useState<any[]>([]);
  const [trendData, setTrendData] = useState<any[]>([]);
  const [stateRegionFilter, setStateRegionFilter] = useState("all");
  const [stateSortKey, setStateSortKey] = useState("total_leads");
  const [stateSortDir, setStateSortDir] = useState(-1);
  const [insightsData, setInsightsData] = useState<any>(null);
  const [selectedStateForTrend, setSelectedStateForTrend] = useState<string>("");

  const stateLeadsChartRef = useRef<HTMLCanvasElement>(null);
  const stateLeadsChartInstance = useRef<Chart | null>(null);
  const stateConvChartRef = useRef<HTMLCanvasElement>(null);
  const stateConvChartInstance = useRef<Chart | null>(null);
  const stateTrendChartRef = useRef<HTMLCanvasElement>(null);
  const stateTrendChartInstance = useRef<Chart | null>(null);

  const { cache, setCache } = useDashboardStore();

  useEffect(() => {
    let active = true;

    const fetchData = async () => {
      const cacheKey = `${period}_StateAnalysis_v2`;
      if (cache[cacheKey]) {
        setRawStatewiseData(cache[cacheKey].rawStatewiseData);
        setTrendData(cache[cacheKey].trendData || []);
        setIsStateLoading(false);
        return;
      }

      setIsStateLoading(true);

      try {
        const { trendData } = await fetchPeriodData(period, '/api/leads/funnel/statewiseData');
        const finalTrendData = trendData;

        // Flatten all period data into a single array preserving state+region pairs
        const flatData: any[] = [];
        finalTrendData.forEach((t: any) => {
          const arr = Array.isArray(t.data) ? t.data : (Array.isArray(t) ? t : []);
          arr.forEach((item: any) => flatData.push(item));
        });

        // Aggregate by state+region composite key to keep COCO and other regions separate
        const aggObj: Record<string, any> = {};
        flatData.forEach((item: any) => {
          const stateVal = (item.state || "").trim();
          const regionVal = (item.region || "").trim();
          const compositeKey = `${stateVal}|||${regionVal}`;
          if (!aggObj[compositeKey]) {
            aggObj[compositeKey] = { ...item };
          } else {
            ['total_leads', 'retail', 'attended_leads', 'tr_scheduled', 'tr_completed', 'bookings'].forEach(k => {
              aggObj[compositeKey][k] = (Number(aggObj[compositeKey][k]) || 0) + (Number(item[k]) || 0);
            });
          }
        });
        const finalRawData = Object.values(aggObj);

        if (active) {
          setRawStatewiseData(finalRawData);
          setTrendData(finalTrendData);
          setIsStateLoading(false);
          setCache(cacheKey, { rawStatewiseData: finalRawData, trendData: finalTrendData });
        }
      } catch (err) {
        console.error("Error fetching statewise funnel data", err);
        if (active) setIsStateLoading(false);
      }
    };

    fetchData();
    return () => { active = false; };
  }, [period]);

  useEffect(() => {
    let active = true;
    const fetchInsights = async () => {
      const insightsKey = `insights_4_${getReferenceDate()}`;
      if (cache[insightsKey]) {
        setInsightsData(cache[insightsKey]);
        setIsInsightsLoading(false);
        return;
      }

      setIsInsightsLoading(true);
      try {
        const iRes = await apiClient.get(`/api/leads/insights?analysis_date=${getReferenceDate()}&page_no=4`);
        if (active && iRes.data) {
          const insData = iRes.data;
          setInsightsData(insData);
          setCache(insightsKey, insData);
        }
      } catch (err) {
        console.error("Error fetching insights for State Analysis", err);
      } finally {
        if (active) setIsInsightsLoading(false);
      }
    };

    fetchInsights();
    return () => { active = false; };
  }, [period]);


  const filteredStates = useMemo(() => {
    let list = rawStatewiseData.map((d: any) => {
      const stateName = (d.state || "").trim();
      const regionName = (d.region || "").trim();
      const total = Number(d.total_leads) || 0;
      const retail = Number(d.retail) || 0;
      const attended = Number(d.attended_leads) || 0;
      const trSched = Number(d.tr_scheduled) || 0;
      const trDone = Number(d.tr_completed) || 0;
      const booking = Number(d.bookings) || 0;

      // Determine the effective region category for filtering
      let effectiveRegion: string;
      if (regionName.toUpperCase() === "COCO") {
        effectiveRegion = "COCO";
      } else if (regionName === "" || stateName === "Other States" || (stateName === "" && regionName === "")) {
        effectiveRegion = "Unknown Region";
      } else {
        effectiveRegion = regionName;
      }

      return {
        ...d,
        state: stateName || "Unknown",
        total_leads: total,
        retail: retail,
        attended_leads: attended,
        tr_scheduled: trSched,
        tr_completed: trDone,
        bookings: booking,
        conv: total > 0 ? (retail / total) * 100 : 0,
        attend_rate: total > 0 ? (attended / total) * 100 : 0,
        tr_conv: trSched > 0 ? (trDone / trSched) * 100 : 0,
        region: effectiveRegion
      };
    });

    const agg: Record<string, any> = {};
    list.forEach(s => {
      const compositeKey = `${s.state}|||${s.region}`;
      if (!agg[compositeKey]) {
        agg[compositeKey] = { ...s };
      } else {
        agg[compositeKey].total_leads += s.total_leads;
        agg[compositeKey].retail += s.retail;
        agg[compositeKey].attended_leads += s.attended_leads;
        agg[compositeKey].tr_scheduled += s.tr_scheduled;
        agg[compositeKey].tr_completed += s.tr_completed;
        agg[compositeKey].bookings += s.bookings;
        const t = agg[compositeKey].total_leads;
        agg[compositeKey].conv = t > 0 ? (agg[compositeKey].retail / t) * 100 : 0;
        agg[compositeKey].attend_rate = t > 0 ? (agg[compositeKey].attended_leads / t) * 100 : 0;
      }
    });

    let finalList = Object.values(agg);

    if (stateRegionFilter !== "all") {
      finalList = finalList.filter((s: any) => s.region === stateRegionFilter);
    }

    return finalList.sort((a: any, b: any) => {
      const valA = (a as any)[stateSortKey] ?? 0;
      const valB = (b as any)[stateSortKey] ?? 0;
      if (typeof valA === "string") {
        return stateSortDir * valA.localeCompare(valB as string);
      }
      return stateSortDir * ((valA as number) - (valB as number));
    });
  }, [rawStatewiseData, stateRegionFilter, stateSortKey, stateSortDir]);

  const toggleSort = (key: string) => {
    if (stateSortKey === key) {
      setStateSortDir(prev => prev * -1);
    } else {
      setStateSortKey(key);
      setStateSortDir(-1);
    }
  };

  const pctBadge = (v: number) => {
    const cls = v >= 70 ? 'good' : v >= 40 ? 'warn' : 'bad';
    return <span className={`kpi-pct ${cls}`}>{v.toFixed(1)}%</span>;
  };

  const convBadge = (v: number) => {
    const cls = v >= 3 ? 'good' : v >= 1.5 ? 'warn' : 'bad';
    return <span className={`kpi-pct ${cls}`}>{v.toFixed(2)}%</span>;
  };

  useEffect(() => {
    const regionColors: Record<string, string> = { North: '#4D9EFF', South: '#00E5A0', East: '#FFB547', West: '#FF6B35', COCO: '#A855F7', 'Unknown Region': '#888899' };

    if (stateLeadsChartRef.current && filteredStates.length > 0) {
      if (stateLeadsChartInstance.current) stateLeadsChartInstance.current.destroy();

      const top12Leads = [...filteredStates].sort((a, b) => b.total_leads - a.total_leads).slice(0, 12);
      stateLeadsChartInstance.current = new Chart(stateLeadsChartRef.current, {
        type: 'bar',
        data: {
          labels: top12Leads.map(s => s.state),
          datasets: [{
            label: 'Leads',
            data: top12Leads.map(s => s.total_leads),
            backgroundColor: top12Leads.map(s => (regionColors[s.region] || '#888899') + '55'),
            borderColor: top12Leads.map(s => regionColors[s.region] || '#888899'),
            borderWidth: 1.5,
            borderRadius: 3,
          }]
        },
        options: {
          ...chartDefaults,
          indexAxis: 'y',
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: '#888899', font: { family: 'Space Mono', size: 9 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
            y: { ticks: { color: '#CCC', font: { family: 'Barlow', size: 11 } }, grid: { display: false } },
          }
        } as any
      });
    }

    if (stateConvChartRef.current && filteredStates.length > 0) {
      if (stateConvChartInstance.current) stateConvChartInstance.current.destroy();

      const top12Conv = [...filteredStates].sort((a, b) => b.conv - a.conv).slice(0, 12);
      stateConvChartInstance.current = new Chart(stateConvChartRef.current, {
        type: 'bar',
        data: {
          labels: top12Conv.map(s => s.state),
          datasets: [{
            label: 'Lead→Retail %',
            data: top12Conv.map(s => s.conv),
            backgroundColor: top12Conv.map(s => (regionColors[s.region] || '#888899') + '55'),
            borderColor: top12Conv.map(s => regionColors[s.region] || '#888899'),
            borderWidth: 1.5,
            borderRadius: 3,
          }]
        },
        options: {
          ...chartDefaults,
          indexAxis: 'y',
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: '#888899', font: { family: 'Space Mono', size: 9 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
            y: { ticks: { color: '#CCC', font: { family: 'Barlow', size: 11 } }, grid: { display: false } },
          }
        } as any
      });
    }
  }, [filteredStates]);

  useEffect(() => {
    if (filteredStates.length > 0 && (!selectedStateForTrend || !filteredStates.find(s => s.state === selectedStateForTrend))) {
      setSelectedStateForTrend(filteredStates[0].state);
    }
  }, [filteredStates, selectedStateForTrend]);

  useEffect(() => {
    if ((period === "6 Months" || period === "Current Month" || period === "Last Month") && stateTrendChartRef.current && trendData.length > 0 && selectedStateForTrend) {
      if (stateTrendChartInstance.current) stateTrendChartInstance.current.destroy();

      const labels = trendData.map(m => m.label);
      const leadsData = trendData.map(m => {
        const stateRecord = m.data.find((s: any) => (s.state || "Unknown").trim() === selectedStateForTrend);
        return stateRecord ? (Number(stateRecord.total_leads) || 0) : 0;
      });
      const retailData = trendData.map(m => {
        const stateRecord = m.data.find((s: any) => (s.state || "Unknown").trim() === selectedStateForTrend);
        return stateRecord ? (Number(stateRecord.retail) || 0) : 0;
      });

      stateTrendChartInstance.current = new Chart(stateTrendChartRef.current, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: 'Total Leads',
              data: leadsData,
              borderColor: '#4D9EFF',
              backgroundColor: 'rgba(77,158,255,0.1)',
              borderWidth: 2,
              tension: 0.4,
              pointBackgroundColor: '#4D9EFF',
              pointRadius: 4,
              fill: true,
            },
            {
              label: 'Retail',
              data: retailData,
              borderColor: '#00E5A0',
              backgroundColor: 'rgba(0,229,160,0.1)',
              borderWidth: 2,
              tension: 0.4,
              pointBackgroundColor: '#00E5A0',
              pointRadius: 4,
              fill: true,
            }
          ]
        },
        options: {
          ...chartDefaults,
          plugins: { legend: { display: true, position: 'bottom', labels: { color: '#888899', font: { family: 'Space Mono', size: 10 } } } },
          scales: {
            x: { ticks: { color: '#888899', font: { family: 'Space Mono', size: 10 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
            y: { ticks: { color: '#CCC', font: { family: 'Barlow', size: 12 } }, grid: { color: 'rgba(255,255,255,0.04)' }, beginAtZero: true },
          }
        } as any
      });
    }
  }, [selectedStateForTrend, trendData, period]);

  return (
    <div className="panel active" id="tab-state">
      <div className="filter-row" style={{ display: 'flex', gap: '20px', marginBottom: '32px', alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '11px', color: 'var(--muted)', fontFamily: 'Space Mono, monospace', letterSpacing: '0.5px', textTransform: 'uppercase' }}>Region</div>
          <select 
            value={stateRegionFilter} 
            onChange={(e) => setStateRegionFilter(e.target.value)}
            style={{
              background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '6px',
              color: 'var(--text)', padding: '10px 14px', fontSize: '13px', fontFamily: 'Barlow, sans-serif',
              minWidth: '200px', cursor: 'pointer', outline: 'none'
            }}
          >
            <option value="all">All Regions</option>
            <option value="North">North</option>
            <option value="South">South</option>
            <option value="East">East</option>
            <option value="West">West</option>
            <option value="COCO">COCO</option>
            <option value="Unknown Region">Unknown Region / Other States</option>
          </select>
        </div>
      </div>

      <div className="grid-2">
        {isStateLoading ? (
          <div className="skeleton skeleton-chart"></div>
        ) : (
          <div className="chart-card">
            <div className="section-header">
              <div className="section-title">Top States by Leads</div>
            </div>
            <canvas ref={stateLeadsChartRef} style={{ maxHeight: '320px' }}></canvas>
          </div>
        )}
        {isStateLoading ? (
          <div className="skeleton skeleton-chart"></div>
        ) : (
          <div className="chart-card">
            <div className="section-header">
              <div className="section-title">State Lead-to-Retail Conversion %</div>
            </div>
            <canvas ref={stateConvChartRef} style={{ maxHeight: '320px' }}></canvas>
          </div>
        )}
      </div>

      {isStateLoading ? (
        <div className="skeleton skeleton-table" style={{ marginTop: '28px' }}></div>
      ) : (
        <div className="table-card" style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', overflow: 'hidden', marginTop: '28px' }}>
          <div className="table-header" style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div className="section-title">State-wise Funnel Detail</div>
            <div className="section-tag" style={{ fontFamily: 'Space Mono, monospace', fontSize: '10px', color: 'var(--red)', background: 'var(--red-dim)', padding: '3px 10px', borderRadius: '4px', letterSpacing: '1px' }}>CLICK COLUMN TO SORT</div>
          </div>
          <div className="scrollable" style={{ maxHeight: '450px', overflowY: 'auto' }}>
            <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ padding: '10px 16px', textAlign: 'left', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>#</th>
                  <th onClick={() => toggleSort('state')} style={{ cursor: 'pointer', padding: '10px 16px', textAlign: 'left', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>State ↕</th>
                  <th onClick={() => toggleSort('region')} style={{ cursor: 'pointer', padding: '10px 16px', textAlign: 'left', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>Region ↕</th>
                  <th onClick={() => toggleSort('total_leads')} style={{ cursor: 'pointer', textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>Leads ↕</th>
                  <th onClick={() => toggleSort('attended_leads')} style={{ cursor: 'pointer', textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>Attended ↕</th>
                  <th onClick={() => toggleSort('tr_scheduled')} style={{ cursor: 'pointer', textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>TR Sched ↕</th>
                  <th onClick={() => toggleSort('tr_completed')} style={{ cursor: 'pointer', textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>TR Done ↕</th>
                  <th onClick={() => toggleSort('bookings')} style={{ cursor: 'pointer', textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>Booking ↕</th>
                  <th onClick={() => toggleSort('retail')} style={{ cursor: 'pointer', textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>Retail ↕</th>
                  <th onClick={() => toggleSort('conv')} style={{ cursor: 'pointer', textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>L→R% ↕</th>
                  <th onClick={() => toggleSort('attend_rate')} style={{ cursor: 'pointer', textAlign: 'right', padding: '10px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>Attend% ↕</th>
                </tr>
              </thead>
              <tbody>
                {filteredStates.map((s: any, i: number) => (
                  <tr key={`${s.state}-${s.region}`} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '11px 16px', fontSize: '13px', fontFamily: 'Barlow, sans-serif' }}>{i + 1}</td>
                    <td style={{ padding: '11px 16px', fontSize: '13px', fontFamily: 'Barlow, sans-serif' }}><strong>{s.state}</strong></td>
                    <td style={{ padding: '11px 16px', fontSize: '13px', fontFamily: 'Barlow, sans-serif' }}>
                      <span style={{ 
                        display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', marginRight: '8px',
                        background: s.region === 'North' ? '#4D9EFF' : s.region === 'South' ? '#00E5A0' : s.region === 'East' ? '#FFB547' : s.region === 'West' ? '#FF6B35' : s.region === 'COCO' ? '#A855F7' : '#888899'
                      }}></span>
                      {s.region}
                    </td>
                    <td style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px' }}>{fmtN(s.total_leads)}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px' }}>{fmtN(s.attended_leads)}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px' }}>{fmtN(s.tr_scheduled)}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px' }}>{fmtN(s.tr_completed)}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px' }}>{fmtN(s.bookings)}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px' }}><strong style={{ color: '#00E5A0' }}>{fmtN(s.retail)}</strong></td>
                    <td style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px' }}>{convBadge(s.conv)}</td>
                    <td style={{ textAlign: 'right', fontFamily: 'Space Mono, monospace', fontSize: '12px', padding: '11px 16px' }}>{pctBadge(s.attend_rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(period === "6 Months" || period === "Current Month" || period === "Last Month") && !isStateLoading && trendData.length > 0 && (
        <div className="chart-card" style={{ marginTop: '28px', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px' }}>
          <div className="section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div className="section-title">{period === "6 Months" ? "6-Month Trend" : "Week-wise Trend"} for Selected State</div>
            <select 
              value={selectedStateForTrend} 
              onChange={(e) => setSelectedStateForTrend(e.target.value)}
              style={{
                background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: '6px',
                color: 'var(--text)', padding: '6px 12px', fontSize: '13px', fontFamily: 'Barlow, sans-serif',
                cursor: 'pointer', outline: 'none'
              }}
            >
              {filteredStates.map((s: any) => <option key={s.state} value={s.state}>{s.state}</option>)}
            </select>
          </div>
          <canvas ref={stateTrendChartRef} style={{ maxHeight: '350px' }}></canvas>
        </div>
      )}

      <InsightsSection insightsData={insightsData} isInsightsLoading={isInsightsLoading} period={period} />
    </div>
  );
}
