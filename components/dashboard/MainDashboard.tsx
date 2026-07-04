"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import "@/app/dashboard.css";
import { useDashboardStore } from "@/store/dashboardStore";
import { getDateRange, setYesterdayOffset } from "@/lib/constant";
import apiClient from "@/lib/apiClient";

const OverviewTab = dynamic(() => import("./OverviewTab"), {
  loading: () => <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}><div className="skeleton skeleton-chart" style={{ height: '400px' }}></div></div>
});
const FunnelDeepDiveTab = dynamic(() => import("./FunnelDeepDiveTab"), {
  loading: () => <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}><div className="skeleton skeleton-chart" style={{ height: '400px' }}></div></div>
});
const ZoneAsmTab = dynamic(() => import("./ZoneAsmTab"), {
  loading: () => <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}><div className="skeleton skeleton-chart" style={{ height: '400px' }}></div></div>
});
const StateAnalysisTab = dynamic(() => import("./StateAnalysisTab"), {
  loading: () => <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}><div className="skeleton skeleton-chart" style={{ height: '400px' }}></div></div>
});
const DropoutIntelTab = dynamic(() => import("./DropoutIntelTab"), {
  loading: () => <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}><div className="skeleton skeleton-chart" style={{ height: '400px' }}></div></div>
});
const LeadsAnalysisTab = dynamic(() => import("./LeadsAnalysisTab"), {
  loading: () => <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}><div className="skeleton skeleton-chart" style={{ height: '400px' }}></div></div>
});
const CampaignsTab = dynamic(() => import("./CampaignsTab"), {
  loading: () => <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}><div className="skeleton skeleton-chart" style={{ height: '400px' }}></div></div>
});
const RTODataTab = dynamic(() => import("./RTOData"), {
  loading: () => <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}><div className="skeleton skeleton-chart" style={{ height: '400px' }}></div></div>
});
const BikeSalesForecastingTab = dynamic(() => import("./BikeSalesForecastingTab"), {
  loading: () => <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}><div className="skeleton skeleton-chart" style={{ height: '400px' }}></div></div>
});
const SparePartsForecastingTab = dynamic(() => import("./SparePartsForecastingTab"), {
  loading: () => <div style={{ padding: '40px', textAlign: 'center', color: 'var(--muted)' }}><div className="skeleton skeleton-chart" style={{ height: '400px' }}></div></div>
});

const fmtN = (n: number | undefined | null) => (n || 0).toLocaleString('en-IN');

export default function MainDashboard() {
  const [period, setPeriod] = useState("Yesterday");
  const [isConfiguringDates, setIsConfiguringDates] = useState(true);

  type DashboardTab = "Overview" | "Funnel Deep-Dive" | "Zone & ASM" | "State Analysis" | "Dropout Intel" | "Leads Analysis" | "Campaigns" | "RTO Data" | "Sales Forecasting" | "Spare Parts";

  const pathname = usePathname();
  const getTabFromPath = (path: string | null): DashboardTab => {
    switch (path) {
      case '/overview': return "Overview";
      case '/funnel-deep-dive': return "Funnel Deep-Dive";
      case '/zone-asm': return "Zone & ASM";
      case '/state-analysis': return "State Analysis";
      case '/dropout-intel': return "Dropout Intel";
      case '/leads-analysis': return "Leads Analysis";
      case '/campaigns': return "Campaigns";
      case '/campaign': return "Campaigns";
      case '/rto-data': return "RTO Data";
      case '/bike-sales-forecasting': return "Sales Forecasting";
      case '/spare-parts': return "Spare Parts";
      default: return "Overview";
    }
  };
  const [activeTab, setActiveTab] = useState<DashboardTab>(() => getTabFromPath(pathname));

  useEffect(() => {
    setActiveTab(getTabFromPath(pathname));
  }, [pathname]);

  useEffect(() => {
    let active = true;
    const checkYesterdayFallback = async () => {
      try {
        const { startDate, endDate } = getDateRange("Yesterday");
        const res = await apiClient.get(`/api/leads/overallLeadData?startDate=${startDate}&endDate=${endDate}`);
        if (active && res.data) {
          const json = res.data;
          const tLeads = Number(json?.total_leads || json?.totalLeads || 0);
          if (tLeads === 0) {
            setYesterdayOffset(2);
          }
        }
      } catch (err: any) {
        if (err?.response?.status !== 401) {
          console.error("Error setting fallback date", err);
        }
      } finally {
        if (active) setIsConfiguringDates(false);
      }
    };
    checkYesterdayFallback();
    return () => { active = false; };
  }, []);

  const handleTabChange = (tabName: DashboardTab, path: string) => {
    setActiveTab(tabName);
    window.history.pushState(null, '', path);
  };

  const { cache } = useDashboardStore();
  const totalLeads = cache[`${period}_Overview`]?.data?.totalLeads || cache[`${period}_DropoutIntel`]?.data?.totalLeads || 0;

  const currentDates = getDateRange(period);
  const dateDisplay = isConfiguringDates 
    ? 'Calculating...' 
    : (currentDates.startDate === currentDates.endDate ? currentDates.startDate : `${currentDates.startDate} to ${currentDates.endDate}`);

  return (
    <div className="container" style={{ position: 'relative', zIndex: 1, maxWidth: '1600px', margin: '0 auto', padding: '0 24px 16px' }}>

      <header>
        <div className="header-left">
          <div className="logo-mark">
            <img 
              src="/revolt-motors-logo.png" 
              alt="Revolt Motors" 
              style={{ 
                width: '100%', 
                height: '100%', 
                objectFit: 'contain', 
                padding: '8px',
                filter: 'brightness(0) invert(1)' 
              }} 
            />
          </div>
          <div className="header-title">
            <h1>Enquiry Funnel Intelligence</h1>
            <p>Revolt Motors · ASM / ZSM Review</p>
          </div>
        </div>
        <div className="header-meta">
          {activeTab !== "RTO Data" && activeTab !== "Sales Forecasting" && activeTab !== "Spare Parts" && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="meta-pill"
              style={{ background: 'var(--card)', color: 'var(--text)', border: '1px solid var(--border)', outline: 'none', cursor: 'pointer', appearance: 'auto', padding: '6px 14px', borderRadius: '20px' }}
            >
              <option value="Yesterday">Yesterday</option>
              <option value="Pulse Week">Pulse Week</option>
              <option value="Current Month">Current Month</option>
              <option value="Last Month">Last Month</option>
              <option value="Current Financial Year">Current Financial Year</option>
              <option value="Last Financial Year">Last Financial Year</option>
            </select>
            <div className="meta-pill" style={{ fontFamily: 'Space Mono, monospace', color: 'var(--primary)', background: 'var(--surface)', border: '1px solid var(--border)', minWidth: '120px' }}>
              📅 {dateDisplay}
            </div>
          </div>
          )}
          <button
            onClick={() => { window.location.href = '/price-tracker'; }}
            className="meta-pill"
            style={{
              background: 'transparent',
              color: 'var(--green)',
              border: '1px solid var(--green)',
              cursor: 'pointer',
              fontWeight: 700,
              transition: 'all 0.2s',
              marginLeft: '4px'
            }}
            onMouseOver={(e) => { e.currentTarget.style.background = 'var(--green)'; e.currentTarget.style.color = 'var(--dark)'; }}
            onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--green)'; }}
          >
            PRICE TRACKER
          </button>
          <button
            onClick={() => {
              localStorage.removeItem('token');
              sessionStorage.removeItem('sessionId');
              window.location.href = '/login';
            }}
            className="meta-pill"
            style={{
              background: 'transparent',
              color: 'var(--red)',
              border: '1px solid var(--red)',
              cursor: 'pointer',
              fontWeight: 700,
              transition: 'all 0.2s',
              marginLeft: '4px'
            }}
            onMouseOver={(e) => { e.currentTarget.style.background = 'var(--red)'; e.currentTarget.style.color = '#fff'; }}
            onMouseOut={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--red)'; }}
          >
            LOGOUT
          </button>
        </div>
      </header>


      <div className="tab-nav">
        <button className={`tab-btn ${activeTab === "Overview" ? "active" : ""}`} onClick={() => handleTabChange("Overview", "/overview")}>Overview</button>
        <button className={`tab-btn ${activeTab === "Funnel Deep-Dive" ? "active" : ""}`} onClick={() => handleTabChange("Funnel Deep-Dive", "/funnel-deep-dive")}>Funnel Deep-Dive</button>
        <button className={`tab-btn ${activeTab === "Zone & ASM" ? "active" : ""}`} onClick={() => handleTabChange("Zone & ASM", "/zone-asm")}>Zone & ASM</button>
        <button className={`tab-btn ${activeTab === "State Analysis" ? "active" : ""}`} onClick={() => handleTabChange("State Analysis", "/state-analysis")}>State Analysis</button>
        <button className={`tab-btn ${activeTab === "Dropout Intel" ? "active" : ""}`} onClick={() => handleTabChange("Dropout Intel", "/dropout-intel")}>Dropout Intel</button>
        <button className={`tab-btn ${activeTab === "Leads Analysis" ? "active" : ""}`} onClick={() => handleTabChange("Leads Analysis", "/leads-analysis")}>Leads Analysis</button>
        <button className={`tab-btn ${activeTab === "Campaigns" ? "active" : ""}`} onClick={() => handleTabChange("Campaigns", "/campaigns")}>Campaigns</button>
        <button className={`tab-btn ${activeTab === "RTO Data" ? "active" : ""}`} onClick={() => handleTabChange("RTO Data", "/rto-data")}>RTO Data</button>
        <button className={`tab-btn ${activeTab === "Sales Forecasting" ? "active" : ""}`} onClick={() => handleTabChange("Sales Forecasting", "/bike-sales-forecasting")}>Bike Forecasting Sales</button>
        <button className={`tab-btn ${activeTab === "Spare Parts" ? "active" : ""}`} onClick={() => handleTabChange("Spare Parts", "/spare-parts")}>Spare Parts Forecasting</button>
      </div>

      <div style={{ minHeight: '600px', position: 'relative' }}>
        {isConfiguringDates ? (
          <div style={{ padding: '80px', textAlign: 'center', color: 'var(--muted)' }}>
            <div className="skeleton skeleton-chart" style={{ height: '400px' }}></div>
          </div>
        ) : (
          <>
            {activeTab === "Overview" && <OverviewTab period={period} />}
            {activeTab === "Funnel Deep-Dive" && <FunnelDeepDiveTab period={period} />}
            {activeTab === "Zone & ASM" && <ZoneAsmTab period={period} />}
            {activeTab === "State Analysis" && <StateAnalysisTab period={period} />}
            {activeTab === "Dropout Intel" && <DropoutIntelTab period={period} />}
            {activeTab === "Leads Analysis" && <LeadsAnalysisTab period={period} />}
            {activeTab === "Campaigns" && <CampaignsTab period={period} />}
            {activeTab === "RTO Data" && <RTODataTab period={period} />}
            {activeTab === "Sales Forecasting" && <BikeSalesForecastingTab />}
            {activeTab === "Spare Parts" && <SparePartsForecastingTab />}
          </>
        )}
      </div>

      <footer style={{ 
        marginTop: '40px', paddingTop: '24px', 
        borderTop: '1px dashed var(--border)', 
        textAlign: 'center'
      }}>
        <p style={{ 
          color: 'var(--muted)', fontSize: '11px', 
          fontFamily: 'Space Mono, monospace', letterSpacing: '2px', 
          textTransform: 'uppercase', margin: 0, padding: 0
        }}>
          Designed and Developed by <strong style={{ color: 'var(--primary)' }}>AI Team</strong>
        </p>
      </footer>
    </div>
  );
}
