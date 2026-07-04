/**
 * RTO Data API Service
 * Fetches monthly and YTD registration data
 */

import apiClient from "@/lib/apiClient";
import { RTORecord } from "../utils/rtoTransformers";

export interface RTOApiResponse {
  monthly: RTORecord[];
  ytd: RTORecord[];
}

/**
 * Fetch monthly RTO registration data
 * @param date - YYYY-MM format
 */
export async function fetchMonthlyRTOData(date: string): Promise<RTORecord[]> {
  const res = await apiClient.get(`/api/leads/registrationData/monthly?date=${date}`);
  return Array.isArray(res.data) ? res.data : [];
}

/**
 * Fetch YTD RTO registration data
 * @param date - YYYY-MM format
 */
export async function fetchYTDRTOData(date: string): Promise<RTORecord[]> {
  const res = await apiClient.get(`/api/leads/registrationData/ytd?date=${date}`);
  return Array.isArray(res.data) ? res.data : [];
}

/**
 * Fetch both monthly and YTD data in parallel
 * @param date - YYYY-MM format
 */
export async function fetchAllRTOData(date: string): Promise<RTOApiResponse> {
  const [monthly, ytd] = await Promise.all([
    fetchMonthlyRTOData(date),
    fetchYTDRTOData(date),
  ]);
  return { monthly, ytd };
}
