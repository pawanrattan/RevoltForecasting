/**
 * Custom hook for fetching and managing RTO data
 * Handles loading, error states, caching, and data transformations
 */

import { useState, useEffect, useMemo, useCallback } from "react";
import { useDashboardStore } from "@/store/dashboardStore";
import { fetchAllRTOData } from "../services/rtoApi";
import {
  processRTOData,
  ProcessedRTORecord,
  getBrandTotals,
  aggregateByState,
  getTopState,
  getTopRTO,
  getHighestCompetitor,
  getRevoltRanking,
  getOverallMarketShare,
  BrandTotal,
  StateAggregation,
} from "../utils/rtoTransformers";

export type ViewMode = "monthly" | "ytd";

export interface RTODataState {
  monthlyData: ProcessedRTORecord[];
  ytdData: ProcessedRTORecord[];
  isLoading: boolean;
  error: string | null;
}

export interface RTOComputedData {
  activeData: ProcessedRTORecord[];
  brandTotals: BrandTotal[];
  stateAggregation: StateAggregation[];
  totalRevoltMonthly: number;
  totalRevoltYTD: number;
  totalMarketMonthly: number;
  totalMarketYTD: number;
  marketShare: number;
  topState: string;
  topRTO: string;
  highestCompetitor: string;
  revoltRanking: number;
}

export function useRTOData(selectedDate: string) {
  const [state, setState] = useState<RTODataState>({
    monthlyData: [],
    ytdData: [],
    isLoading: true,
    error: null,
  });
  const [viewMode, setViewMode] = useState<ViewMode>("monthly");

  const { cache, setCache } = useDashboardStore();

  const fetchData = useCallback(async () => {
    if (!selectedDate) return;

    const cacheKey = `RTO_${selectedDate}`;
    const cached = cache[cacheKey];

    if (cached) {
      setState({
        monthlyData: cached.monthlyData,
        ytdData: cached.ytdData,
        isLoading: false,
        error: null,
      });
      return;
    }

    setState((prev) => ({ ...prev, isLoading: true, error: null }));

    try {
      const { monthly, ytd } = await fetchAllRTOData(selectedDate);
      const processedMonthly = processRTOData(monthly, "CM");
      const processedYTD = processRTOData(ytd, "YTD");

      setState({
        monthlyData: processedMonthly,
        ytdData: processedYTD,
        isLoading: false,
        error: null,
      });

      setCache(cacheKey, {
        monthlyData: processedMonthly,
        ytdData: processedYTD,
      });
    } catch (err: any) {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: err.message || "Failed to fetch RTO data",
      }));
    }
  }, [selectedDate, cache, setCache]);

  useEffect(() => {
    fetchData();
  }, [selectedDate]);

  const computed: RTOComputedData = useMemo(() => {
    const activeData = viewMode === "monthly" ? state.monthlyData : state.ytdData;
    const brandTotals = getBrandTotals(activeData);
    const stateAggregation = aggregateByState(activeData);
    const totalRevoltMonthly = state.monthlyData.reduce((s, r) => s + r.REVOLT, 0);
    const totalRevoltYTD = state.ytdData.reduce((s, r) => s + r.REVOLT, 0);
    const totalMarketMonthly = state.monthlyData.reduce((s, r) => s + r.totalMarket, 0);
    const totalMarketYTD = state.ytdData.reduce((s, r) => s + r.totalMarket, 0);
    const marketShare = getOverallMarketShare(activeData);
    const topState = getTopState(activeData);
    const topRTO = getTopRTO(activeData);
    const highestCompetitor = getHighestCompetitor(activeData);
    const revoltRanking = getRevoltRanking(activeData);

    return {
      activeData,
      brandTotals,
      stateAggregation,
      totalRevoltMonthly,
      totalRevoltYTD,
      totalMarketMonthly,
      totalMarketYTD,
      marketShare,
      topState,
      topRTO,
      highestCompetitor,
      revoltRanking,
    };
  }, [state.monthlyData, state.ytdData, viewMode]);

  return {
    ...state,
    ...computed,
    viewMode,
    setViewMode,
    refetch: fetchData,
  };
}
