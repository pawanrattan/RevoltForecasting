import { useEffect, useRef, useState } from "react";
import apiClient from "@/lib/apiClient";

export const fmt = (n: number | undefined | null) => { n = n || 0; return n >= 1000 ? (n/1000).toFixed(1)+'K' : n.toString(); };
export const fmtN = (n: number | undefined | null) => (n || 0).toLocaleString('en-IN');
export const pctN = (a: number | undefined | null, b: number | undefined | null) => b ? +(((a||0)/b)*100).toFixed(1) : 0;

export const chartDefaults = {
  responsive: true, maintainAspectRatio: true,
  plugins: { legend: { labels: { color: '#888899', font: { family: 'Space Mono', size: 10 } } } },
  scales: {
    x: { ticks: { color: '#888899', font: { family: 'Space Mono', size: 10 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
    y: { ticks: { color: '#888899', font: { family: 'Space Mono', size: 10 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
  }
};

export const MultiSelectDropdown = ({ title, options, selected, onChange }: { title: string, options: string[], selected: string[], onChange: (val: string[]) => void }) => {
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isAll = selected.length === 0;
  const toggleAll = () => onChange([]);
  const toggleOption = (opt: string) => {
    if (selected.includes(opt)) {
      onChange(selected.filter(x => x !== opt));
    } else {
      onChange([...selected, opt]);
    }
  };

  return (
    <div ref={wrapperRef} style={{ position: 'relative' }}>
      <div style={{ fontSize: '11px', color: 'var(--muted)', fontFamily: 'Space Mono, monospace', letterSpacing: '0.5px', marginBottom: '8px', textTransform: 'uppercase' }}>
        {title}
      </div>
      <div 
        onClick={() => setIsOpen(!isOpen)}
        style={{
          background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '6px',
          color: 'var(--text)', padding: '10px 14px', fontSize: '13px', fontFamily: 'Barlow, sans-serif',
          cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          minWidth: '160px', width: '100%', transition: 'border-color 0.2s'
        }}
        onMouseOver={(e) => e.currentTarget.style.borderColor = 'var(--red)'}
        onMouseOut={(e) => e.currentTarget.style.borderColor = 'var(--border)'}
      >
        <span style={{ fontWeight: isAll ? 400 : 600 }}>
          {isAll ? 'All Selected' : `${selected.length} Selected`}
        </span>
        <span style={{ fontSize: '10px', color: 'var(--muted)', transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s', marginLeft: '12px' }}>▼</span>
      </div>

      {isOpen && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, marginTop: '8px',
          background: 'var(--card2)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', padding: '12px 16px',
          minWidth: '240px', maxHeight: '280px', overflowY: 'auto', zIndex: 100,
          display: 'flex', flexDirection: 'column', gap: '10px', boxShadow: '0 8px 32px rgba(0,0,0,0.6)'
        }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '13px' }}>
            <input type="checkbox" checked={isAll} onChange={toggleAll} style={{ width: '16px', height: '16px', accentColor: 'var(--red)', cursor: 'pointer' }} />
            <span style={{ fontWeight: isAll ? 600 : 400, color: isAll ? 'var(--text)' : 'var(--muted)' }}>All {title}</span>
          </label>
          <div style={{ height: '1px', background: 'var(--border)', margin: '4px 0' }}></div>
          {options.map(o => {
            const isSel = selected.includes(o);
            return (
              <label key={o} style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '13px' }}>
                <input type="checkbox" checked={isSel} onChange={() => toggleOption(o)} style={{ width: '16px', height: '16px', accentColor: 'var(--red)', cursor: 'pointer' }} />
                <span style={{ fontWeight: isSel ? 600 : 400, color: isSel ? 'var(--text)' : 'var(--muted)' }}>{o}</span>
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const parseLeadData = (obj: any) => ({
  totalLeads: Number(obj.totalLeads || obj.total_leads) || 0,
  attended: Number(obj.attended || obj.attended_leads) || 0,
  tr_scheduled: Number(obj.tr_scheduled) || 0,
  tr_completed: Number(obj.tr_completed) || 0,
  bookings: Number(obj.bookings || obj.booking) || 0,
  retail: Number(obj.retail || obj.won) || 0
});

import { getDateRange, getSixMonthRanges, getFourWeekRanges, getMonthWiseRanges, getFinancialYearMonthlyRanges } from '@/lib/constant';

export async function fetchPeriodData(period: string, endpoint: string) {
  const isSnakeCase = endpoint.includes('funnel/');
  const dStart = isSnakeCase ? 'start_date' : 'startDate';
  const dEnd = isSnakeCase ? 'end_date' : 'endDate';

  let ranges: { startDate: string; endDate: string; label: string }[] = [];

  if (period === "6 Months") {
    ranges = getSixMonthRanges().months;
  } else if (period === "Current Financial Year" || period === "Last Financial Year") {
    ranges = getFinancialYearMonthlyRanges(period).months;
  } else if (period === "Current Month" || period === "Last Month") {
    ranges = getMonthWiseRanges(period).weeks;
  } else {
    const r = getDateRange(period);
    const label = period === 'Yesterday' ? 'Yesterday' : period === '1 Week' ? 'Past 7 Days' : period;
    ranges = [{ startDate: r.startDate, endDate: r.endDate, label }];
  }

  const promises = ranges.map(r => {
    const connector = endpoint.includes('?') ? '&' : '?';
    const url = `${endpoint}${connector}${dStart}=${r.startDate}&${dEnd}=${r.endDate}`;
    return apiClient.get(url).then(res => res.data);
  });

  const results = await Promise.all(promises);

  const trendData = ranges.map((r, i) => ({
    label: r.label,
    data: Array.isArray(results[i]) ? results[i] : (results[i]?.data !== undefined ? results[i].data : results[i])
  }));

  return { trendData, results };
}


export function aggregateResults(trendData: any[], primaryKey: string, numericKeys: string[]) {
  const aggObj: Record<string, any> = {};
  trendData.forEach(t => {
     const arr = Array.isArray(t.data) ? t.data : (Array.isArray(t) ? t : []);
     arr.forEach((item: any) => {
        const pkValue = (item[primaryKey] || "Unknown").trim();
        if (!aggObj[pkValue]) {
           aggObj[pkValue] = { ...item };
        } else {
           numericKeys.forEach(k => {
              aggObj[pkValue][k] = (Number(aggObj[pkValue][k]) || 0) + (Number(item[k]) || 0);
           });
        }
     });
  });
  return Object.values(aggObj);
}

export const FunnelArrow = ({ direction = 'right' }: { direction?: 'right' | 'down' }) => (
  <div className={`funnel-arrow ${direction === 'down' ? 'funnel-arrow-down' : ''}`}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      {direction === 'right' ? (
        <path d="M9 18l6-6-6-6"/>
      ) : (
        <path d="M6 9l6 6 6-6"/>
      )}
    </svg>
  </div>
);


