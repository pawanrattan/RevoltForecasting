"use client";

import React, { useEffect, useState, useRef, useMemo } from "react";
import { getReferenceDate } from "@/lib/constant";
import apiClient from "@/lib/apiClient";
import { fmtN, chartDefaults } from "./shared";
import Chart from "chart.js/auto";
import { ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";
import { InsightsSection } from "./InsightsSection";
import { useDashboardStore } from "@/store/dashboardStore";

interface CampaignsTabProps {
  period: string;
}

type SortConfig = {
  key: string;
  direction: 'asc' | 'desc';
} | null;

export default function CampaignsTab({ period }: CampaignsTabProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [rawCampaignData, setRawCampaignData] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: 'spend', direction: 'desc' });
  const [insightsData, setInsightsData] = useState<any>(null);
  const [isInsightsLoading, setIsInsightsLoading] = useState(true);
  const { cache, setCache } = useDashboardStore();

  const spendChartRef = useRef<HTMLCanvasElement>(null);
  const ctrChartRef = useRef<HTMLCanvasElement>(null);
  const spendChartInstance = useRef<Chart | null>(null);
  const ctrChartInstance = useRef<Chart | null>(null);

  useEffect(() => {
    let active = true;

    const fetchData = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const refDate = getReferenceDate();
        let res = await apiClient.get(`/api/leads/facebook/campaignData?analysis_date=${refDate}`);
        let json = res.data;

        // Fallback Logic: If today's/reference data is empty, try falling back to yesterday/previous day
        const isDataEmpty = (data: any) => {
          if (!data) return true;
          let ds = "[]";
          if (period === "Yesterday") ds = data.daily_data || "[]";
          else if (period === "Pulse Week") ds = data.weekly_data || "[]";
          else if (period === "Current Month") ds = data.monthly_data || "[]";
          else if (period === "Last Month") ds = data.last_month_analysis || "[]";
          // else if (period === "6 Months") ds = data.six_month_data || "[]";
          else if (period === "Current Financial Year") ds = data.ytd_data || "[]";
          else if (period === "Last Financial Year") ds = data.past_ytd_data || "[]";
          return ds === "[]" || ds === "null";
        };

        if (isDataEmpty(json)) {
          const dateObj = new Date(refDate);
          dateObj.setDate(dateObj.getDate() - 1);
          const fallbackDate = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
          res = await apiClient.get(`/api/leads/facebook/campaignData?analysis_date=${fallbackDate}`);
          json = res.data;
        }

        if (active && json) {
          let dataString = "[]";
          if (period === "Yesterday") dataString = json.daily_data || "[]";
          else if (period === "Pulse Week") dataString = json.weekly_data || "[]";
          else if (period === "Current Month") dataString = json.monthly_data || "[]";
          else if (period === "Last Month") dataString = json.last_month_analysis || "[]";
          // else if (period === "6 Months") dataString = json.six_month_data || "[]";
          else if (period === "Current Financial Year") dataString = json.ytd_data || "[]";
          else if (period === "Last Financial Year") dataString = json.past_ytd_data || "[]";

          try {
            const parsedArray = JSON.parse(dataString);
            const processedData = Array.isArray(parsedArray) ? parsedArray.map((campaign: any) => {
              const flattened = { ...campaign };
              
              const spend = parseFloat(campaign.spend) || 0;
              const clicks = parseFloat(campaign.clicks) || 0;
              const impressions = parseFloat(campaign.impressions) || 0;
              
              let linkClicks = 0;
              let leads = 0;
              
              if (Array.isArray(campaign.actions)) {
                const linkClickAction = campaign.actions.find((a: any) => a.action_type === 'link_click');
                if (linkClickAction) {
                  linkClicks = parseFloat(linkClickAction.value) || 0;
                }
                
                const leadAction = campaign.actions.find((a: any) => a.action_type === 'lead');
                if (leadAction) {
                  leads = parseFloat(leadAction.value) || 0;
                }
              }

              flattened['link_click'] = linkClicks;
              flattened['leads'] = leads;
              flattened['cpc'] = clicks > 0 ? spend / clicks : 0;
              flattened['cpc_link'] = linkClicks > 0 ? spend / linkClicks : 0;
              flattened['cpl'] = leads > 0 ? spend / leads : 0;
              flattened['ctr_link'] = impressions > 0 ? (linkClicks / impressions) * 100 : 0;
              flattened['ctr_all'] = impressions > 0 ? (clicks / impressions) * 100 : 0;
              
              return flattened;
            }) : [];
            setRawCampaignData(processedData);
          } catch (e) {
            console.error("Error parsing campaign data JSON", e);
            setRawCampaignData([]);
          }
        }
      } catch (err: any) {
         if (active) setError(err.message || "An error occurred");
      } finally {
        if (active) setIsLoading(false);
      }
    };

    fetchData();

    return () => { active = false; };
  }, [period]);

  useEffect(() => {
    let active = true;
    const fetchInsights = async () => {
      const insightsKey = `insights_7_${getReferenceDate()}`;
      if (cache[insightsKey]) {
        setInsightsData(cache[insightsKey]);
        setIsInsightsLoading(false);
        return;
      }

      try {
        const iRes = await apiClient.get(`/api/leads/insights?analysis_date=${getReferenceDate()}&page_no=7`);
        if (active && iRes.data) {
          const insData = iRes.data;
          setInsightsData(insData);
          setCache(insightsKey, insData);
        }
      } catch (err) {
        console.error("Error fetching insights for Campaigns", err);
      } finally {
        if (active) setIsInsightsLoading(false);
      }
    };

    setIsInsightsLoading(true);
    fetchInsights();
    return () => { active = false; };
  }, [period]);

  // Sorting Logic
  const campaignData = useMemo(() => {
    if (!sortConfig) return rawCampaignData;

    return [...rawCampaignData].sort((a, b) => {
      const valA = a[sortConfig.key];
      const valB = b[sortConfig.key];
      
      const numA = parseFloat(valA);
      const numB = parseFloat(valB);

      if (!isNaN(numA) && !isNaN(numB)) {
        return sortConfig.direction === 'asc' ? numA - numB : numB - numA;
      }

      const strA = String(valA || "").toLowerCase();
      const strB = String(valB || "").toLowerCase();
      
      if (strA < strB) return sortConfig.direction === 'asc' ? -1 : 1;
      if (strA > strB) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [rawCampaignData, sortConfig]);

  // Aggregated Stats
  const stats = useMemo(() => {
    if (rawCampaignData.length === 0) return null;
    
    const totalSpend = rawCampaignData.reduce((sum, c) => sum + (parseFloat(c.spend) || 0), 0);
    const totalImpressions = rawCampaignData.reduce((sum, c) => sum + (parseFloat(c.impressions) || 0), 0);
    const totalClicks = rawCampaignData.reduce((sum, c) => sum + (parseFloat(c.clicks) || 0), 0);
    const totalLinkClicks = rawCampaignData.reduce((sum, c) => sum + (parseFloat(c.link_click) || 0), 0);
    const totalLeads = rawCampaignData.reduce((sum, c) => sum + (parseFloat(c.leads) || 0), 0);
    
    return {
      totalSpend,
      totalImpressions,
      totalClicks,
      totalLinkClicks,
      totalLeads,
      avgCTR: totalImpressions > 0 ? (totalLinkClicks / totalImpressions) * 100 : 0,
      avgCPC: totalClicks > 0 ? totalSpend / totalClicks : 0,
      avgCPL: totalLeads > 0 ? totalSpend / totalLeads : 0,
      campaignCount: rawCampaignData.length
    };
  }, [rawCampaignData]);

  // Handle Charts
  useEffect(() => {
    if (!isLoading && rawCampaignData.length > 0) {
      const topBySpend = [...rawCampaignData].sort((a, b) => (parseFloat(b.spend) || 0) - (parseFloat(a.spend) || 0)).slice(0, 8);
      
      const truncateLabel = (label: string, limit: number = 20) => {
        const parts = label.split('|');
        const cleanName = parts.pop()?.trim() || label;
        return cleanName.length > limit ? cleanName.substring(0, limit) + '...' : cleanName;
      };

      if (spendChartRef.current) {
        const ctx = spendChartRef.current.getContext('2d');
        if (ctx) {
          if (spendChartInstance.current) spendChartInstance.current.destroy();
          const gradient = ctx.createLinearGradient(0, 0, 0, spendChartRef.current.height);
          gradient.addColorStop(0, 'rgba(77, 158, 255, 0.4)');
          gradient.addColorStop(1, 'rgba(77, 158, 255, 0.05)');
          spendChartInstance.current = new Chart(spendChartRef.current, {
            type: 'bar',
            data: {
              labels: topBySpend.map(c => truncateLabel(c.campaign_name, 15)),
              datasets: [{
                label: 'Spend (₹)',
                data: topBySpend.map(c => parseFloat(c.spend) || 0),
                backgroundColor: gradient,
                borderColor: '#4D9EFF',
                borderWidth: 2,
                borderRadius: 4,
                hoverBackgroundColor: 'rgba(77, 158, 255, 0.6)',
              }]
            },
            options: {
              ...chartDefaults,
              scales: {
                x: { grid: { display: false }, ticks: { maxRotation: 45, minRotation: 45, color: '#888899', font: { family: 'Space Mono', size: 10 } } },
                y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#888899', font: { family: 'Space Mono', size: 10 }, callback: (val: string | number) => '₹' + fmtN(val as number) } }
              }
            } as any
          });
        }
      }

      if (ctrChartRef.current) {
        const ctx = ctrChartRef.current.getContext('2d');
        if (ctx) {
          if (ctrChartInstance.current) ctrChartInstance.current.destroy();
          const gradAll = ctx.createLinearGradient(0, 0, ctrChartRef.current.width, 0);
          gradAll.addColorStop(0, 'rgba(255, 181, 71, 0.4)');
          gradAll.addColorStop(1, 'rgba(255, 181, 71, 0.05)');
          const gradLink = ctx.createLinearGradient(0, 0, ctrChartRef.current.width, 0);
          gradLink.addColorStop(0, 'rgba(0, 229, 160, 0.4)');
          gradLink.addColorStop(1, 'rgba(0, 229, 160, 0.05)');
          ctrChartInstance.current = new Chart(ctrChartRef.current, {
            type: 'bar',
            data: {
              labels: topBySpend.map(c => truncateLabel(c.campaign_name, 20)),
              datasets: [
                { label: 'CTR (All) %', data: topBySpend.map(c => c.ctr_all), backgroundColor: gradAll, borderColor: '#FFB547', borderWidth: 1.5, borderRadius: 4 },
                { label: 'CTR (Link) %', data: topBySpend.map(c => c.ctr_link), backgroundColor: gradLink, borderColor: '#00E5A0', borderWidth: 1.5, borderRadius: 4 }
              ]
            },
            options: {
              ...chartDefaults,
              indexAxis: 'y',
              layout: { padding: { left: 10 } },
              scales: {
                x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#888899', font: { family: 'Space Mono', size: 10 }, callback: (val: string | number) => val + '%' } },
                y: { grid: { display: false }, ticks: { color: '#888899', font: { family: 'Space Mono', size: 11, weight: 'bold' } } }
              }
            } as any
          });
        }
      }
    }
  }, [isLoading, rawCampaignData]);

  const requestSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'desc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'desc') {
      direction = 'asc';
    }
    setSortConfig({ key, direction });
  };

  const priorityColumns = [
    'campaign_id', 'campaign_name', 'impressions', 'reach', 'spend', 'leads', 'cpl', 'clicks', 
    'link_click', 'frequency', 'cpm', 'cpc', 'cpc_link', 'ctr_all', 'ctr_link'
  ];

  const getHeaderDescription = (key: string) => {
    const descriptions: Record<string, string> = {
      'cpc': 'Cost Per Click (All)',
      'cpc_link': 'Cost Per Link Click',
      'cpl': 'Cost Per Lead',
      'ctr_all': 'Click Rate (All)',
      'ctr_link': 'Click Rate (Link)',
      'cpm': 'Cost/1,000 Imps',
    };
    return descriptions[key] || null;
  };

  const formatHeader = (key: string) => {
    const mapping: Record<string, string> = {
      'link_click': 'Link Clicks',
      'leads': 'Leads',
      'cpl': 'CPL',
      'cpm': 'CPM', 'cpc': 'CPC', 'cpc_link': 'CPC (Link)',
      'ctr_link': 'CTR (Link)', 'ctr_all': 'CTR (All)', 'campaign_id': 'ID'
    };
    if (mapping[key]) return mapping[key];
    return key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
  };

  const formatCellValue = (key: string, value: any) => {
    if (value === null || value === undefined) return "-";
    const lowerKey = key.toLowerCase();
    const numValue = Number(value);
    
    if (lowerKey === 'spend' || lowerKey.includes('cpc') || lowerKey === 'cpl') {
       return !isNaN(numValue) ? `₹${numValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : value;
    }
    if (lowerKey.includes('ctr_')) {
        return !isNaN(numValue) ? `${numValue.toFixed(2)}%` : value;
    }
    const integers = ['impressions', 'reach', 'clicks', 'link_click', 'leads'];
    if (integers.includes(lowerKey)) return !isNaN(numValue) ? fmtN(numValue) : value;
    if (['cpm', 'frequency'].includes(lowerKey)) return !isNaN(numValue) ? numValue.toFixed(2) : value;
    return String(value);
  };

  const getPctBadge = (val: number, type: 'ctr' | 'cpc') => {
    let cls = 'warn';
    if (type === 'ctr') {
        cls = val >= 1.5 ? 'good' : val >= 0.7 ? 'warn' : 'bad';
    } else {
        cls = val <= 10 ? 'good' : val <= 25 ? 'warn' : 'bad';
    }
    return <span className={`kpi-pct ${cls}`}>{val.toFixed(2)}{type==='ctr'?'%':''}</span>;
  };

  return (
    <div className="panel active">
      <div className="section-header" style={{ marginBottom: '24px' }}>
        <div className="section-title">Facebook Campaigns Dashboard</div>
        <div className="section-tag">{period.toUpperCase()}</div>
      </div>

      {isLoading ? (
        <>
          <div className="grid-4" style={{ marginBottom: '24px' }}>
            {Array(4).fill(0).map((_, i) => <div key={i} className="skeleton skeleton-kpi"></div>)}
          </div>
          <div className="grid-2" style={{ marginBottom: '24px' }}>
            <div className="skeleton skeleton-chart"></div>
            <div className="skeleton skeleton-chart"></div>
          </div>
          <div className="skeleton skeleton-table" style={{ height: '400px' }}></div>
        </>
      ) : error ? (
        <div style={{ color: 'var(--red)', padding: '20px', background: 'rgba(232, 0, 29, 0.1)', borderRadius: '8px' }}>{error}</div>
      ) : campaignData.length > 0 ? (
        <>
          {stats && (
            <div className="grid-5" style={{ marginBottom: '32px' }}>
              <div className="kpi-card" style={{"--accent-color": "var(--blue)"} as any}>
                <div className="kpi-label">Total Ad Spend</div>
                <div className="kpi-value" style={{ color: 'var(--blue)' }}>₹{fmtN(stats.totalSpend)}</div>
                <div className="kpi-sub">{stats.campaignCount} Active Campaigns</div>
              </div>
              <div className="kpi-card" style={{"--accent-color": "var(--cyan)"} as any}>
                <div className="kpi-label">Total Leads</div>
                <div className="kpi-value" style={{ color: 'var(--cyan)' }}>{fmtN(stats.totalLeads)}</div>
                <div className="kpi-sub">Avg CPL: ₹{stats.avgCPL.toFixed(2)}</div>
              </div>
              <div className="kpi-card" style={{"--accent-color": "var(--green)"} as any}>
                <div className="kpi-label">Total Link Clicks</div>
                <div className="kpi-value" style={{ color: 'var(--green)' }}>{fmtN(stats.totalLinkClicks)}</div>
                <div className="kpi-sub">{fmtN(stats.totalClicks)} Total Clicks</div>
              </div>
              <div className="kpi-card" style={{"--accent-color": "var(--amber)"} as any}>
                <div className="kpi-label">Average CTR (Link)</div>
                <div className="kpi-value" style={{ color: 'var(--amber)' }}>{stats.avgCTR.toFixed(2)}%</div>
                <div className="kpi-sub">Performance vs Impressions</div>
              </div>
              <div className="kpi-card" style={{"--accent-color": "var(--purple)"} as any}>
                <div className="kpi-label">Average CPC</div>
                <div className="kpi-value" style={{ color: 'var(--purple)' }}>₹{stats.avgCPC.toFixed(2)}</div>
                <div className="kpi-sub">Cost Efficiency</div>
              </div>
            </div>
          )}

          <div className="grid-2" style={{ marginBottom: '40px' }}>
            <div className="chart-card">
              <div className="section-header"><div className="section-title">Spend by Campaign (Top 8)</div></div>
              <div style={{ height: '300px' }}><canvas ref={spendChartRef}></canvas></div>
            </div>
            <div className="chart-card">
              <div className="section-header" style={{ marginBottom: '16px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <div className="section-title">CTR Distribution (Top 8)</div>
                  <div style={{ fontSize: '10px', color: 'var(--muted)', fontWeight: 400, textTransform: 'none', lineHeight: '1.4' }}>
                    <span style={{ color: 'var(--green)', fontWeight: 600 }}>CTR (Link):</span> % of impressions with link click.<br/>
                    <span style={{ color: 'var(--amber)', fontWeight: 600 }}>CTR (All):</span> % of impressions with any click.
                  </div>
                </div>
              </div>
              <div style={{ height: '300px' }}><canvas ref={ctrChartRef}></canvas></div>
            </div>
          </div>

          <div className="table-card" style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', overflow: 'hidden' }}>
            <div className="table-header" style={{ padding: '20px 24px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div className="section-title">Campaign Performance Detail</div>
              <div className="section-tag" style={{ fontFamily: 'Space Mono, monospace', fontSize: '10px', color: 'var(--red)', background: 'var(--red-dim)', padding: '3px 10px', borderRadius: '4px', letterSpacing: '1px' }}>FACEBOOK ADS</div>
            </div>
            <div className="custom-scrollbar" style={{ overflowX: 'auto', overflowY: 'auto', maxHeight: '500px' }}>
              <table style={{ width: '100%', minWidth: '1400px', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead style={{ position: 'sticky', top: 0, background: 'var(--surface)', zIndex: 10, boxShadow: '0 1px 0 var(--border)' }}>
                  <tr>
                    <th style={{ padding: '12px 16px', fontSize: '10px', color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' }}>#</th>
                    {priorityColumns.map(col => {
                      const isSorted = sortConfig?.key === col;
                      return (
                        <th 
                          key={col} 
                          onClick={() => requestSort(col)}
                          style={{ 
                            padding: '12px 16px', fontSize: '10px', color: isSorted ? 'var(--text)' : 'var(--muted)', 
                            textTransform: 'uppercase', letterSpacing: '1px', fontFamily: 'Space Mono, monospace', 
                            background: 'var(--surface)', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap',
                            cursor: 'pointer', transition: 'all 0.2s'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = 'var(--card2)'}
                          onMouseLeave={(e) => e.currentTarget.style.background = 'var(--surface)'}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: col === 'campaign_name' ? 'flex-start' : 'flex-end' }}>
                            <div style={{ textAlign: col === 'campaign_name' ? 'left' : 'right' }}>
                                {formatHeader(col)}
                                {getHeaderDescription(col) && <div style={{ fontSize: '8px', opacity: 0.6, fontWeight: 400, textTransform: 'none' }}>{getHeaderDescription(col)}</div>}
                            </div>
                            {isSorted ? (
                              sortConfig.direction === 'asc' ? <ArrowUp size={12} strokeWidth={3} /> : <ArrowDown size={12} strokeWidth={3} />
                            ) : <ArrowUpDown size={12} opacity={0.3} />}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {campaignData.map((row, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid var(--border)', transition: 'background 0.2s' }} className="table-row-hover">
                      <td style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
                        <span style={{ 
                          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '22px', height: '22px', borderRadius: '50%', 
                          fontSize: '11px', fontWeight: 700, fontFamily: 'Space Mono, monospace',
                          ...(idx===0 ? {background: 'var(--amber)', color: 'var(--dark)'} : 
                              idx===1 ? {background: 'var(--muted)', color: 'var(--dark)'} : 
                              idx===2 ? {background: '#cd7f32', color: 'var(--dark)'} : 
                              {background: 'var(--card2)', color: 'var(--muted)'})
                        }}>{idx+1}</span>
                      </td>
                      {priorityColumns.map(col => {
                        const val = row[col];
                        const isNumeric = col !== 'campaign_name' && col !== 'campaign_id';
                        const isCTR = col.includes('ctr_');
                        const isCPC = col.includes('cpc');
                        
                        return (
                          <td key={col} style={{ 
                            padding: '12px 16px', fontSize: isNumeric ? '12px' : '13px', 
                            color: col === 'campaign_name' ? 'var(--blue)' : 'var(--text)', 
                            borderBottom: '1px solid var(--border)', whiteSpace: isNumeric ? 'nowrap' : 'normal',
                            textAlign: isNumeric ? 'right' : 'left',
                            fontFamily: isNumeric ? 'Space Mono, monospace' : 'Barlow, sans-serif',
                            fontWeight: col === 'campaign_name' ? 600 : (isNumeric ? 500 : 400)
                          }}>
                            {isCTR ? getPctBadge(parseFloat(val) || 0, 'ctr') : 
                             isCPC && col !== 'cpc' && col !== 'cpl' ? <span style={{ color: 'var(--purple)' }}>{formatCellValue(col, val)}</span> :
                             col === 'spend' ? <strong style={{ color: 'var(--amber)' }}>{formatCellValue(col, val)}</strong> :
                             col === 'leads' ? <strong style={{ color: 'var(--cyan)' }}>{formatCellValue(col, val)}</strong> :
                             col === 'cpl' ? <strong style={{ color: 'var(--purple)' }}>{formatCellValue(col, val)}</strong> :
                             col === 'link_click' ? <strong style={{ color: 'var(--green)' }}>{formatCellValue(col, val)}</strong> :
                             formatCellValue(col, val)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div style={{ color: 'var(--muted)', padding: '60px', textAlign: 'center', background: 'var(--card)', borderRadius: '12px', border: '1px dashed var(--border)' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>📊</div>
          No campaign data available for the period "{period}".
        </div>
      )}
      
      <style jsx>{`
        .table-row-hover:hover { background: rgba(255, 255, 255, 0.02); }
        .grid-5 { display: grid; grid-template-columns: repeat(5, 1fr); gap: 16px; }
        .custom-scrollbar::-webkit-scrollbar { width: 6px; height: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: var(--border); border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: var(--primary-light); }
        .kpi-pct { padding: 2px 8px; borderRadius: 12px; font-size: 11px; font-weight: 700; display: inline-block; min-width: 50px; text-align: center; }
        .kpi-pct.good { background: rgba(0, 229, 160, 0.15); color: #00E5A0; border: 1px solid rgba(0, 229, 160, 0.3); }
        .kpi-pct.warn { background: rgba(255, 181, 71, 0.15); color: #FFB547; border: 1px solid rgba(255, 181, 71, 0.3); }
        .kpi-pct.bad { background: rgba(232, 0, 29, 0.15); color: #E8001D; border: 1px solid rgba(232, 0, 29, 0.3); }
        @media (max-width: 1200px) { .grid-5, .grid-4 { grid-template-columns: repeat(2, 1fr); } }
        @media (max-width: 600px) { .grid-5, .grid-4 { grid-template-columns: 1fr; } }
      `}</style>
      <InsightsSection insightsData={insightsData} isInsightsLoading={isInsightsLoading} period={period} />
    </div>
  );
}
