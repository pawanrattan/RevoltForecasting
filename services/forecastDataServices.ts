import { fetchSixMonthRetailData, fetchRegistrationData, fetchMonthlyTotalSales, getDemandForecast } from "@/repository/ForecastDataRepository";
import { getLastMonthsRange, getLastTwoFinancialYearsRange, formatDateLocal } from "@/utils/commonHelper";

/**
 * Fetches retail data for last 3 months (current year), last 4 months (last year),
 * registration data, and monthly total sales for trend analysis.
 */
export async function getForecastData(date: string) {
    const now = new Date(date);
    const lastYear = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());

    const currentYearDateRange = getLastMonthsRange(now, 3);
    const lastYearDateRange = getLastMonthsRange(lastYear, 4);
    const lastFYRange = getLastTwoFinancialYearsRange(now);

    const [retailData, lastYearRetailData, registrationData, monthlyTotalSales] = await Promise.all([
        fetchSixMonthRetailData(currentYearDateRange.startDate, currentYearDateRange.endDate),
        fetchSixMonthRetailData(lastYearDateRange.startDate, lastYearDateRange.endDate),
        fetchRegistrationData(formatDateLocal(lastFYRange.startDate), formatDateLocal(lastFYRange.endDate)),
        fetchMonthlyTotalSales(),
    ]);

    return { retailData, lastYearRetailData, registrationData, monthlyTotalSales };
}

/**
 * Retrieves the stored demand forecast for a given date from DB.
 */
export async function getDemandForecastByDate(date: string) {
    const [yearStr, monthStr] = date.split("-");
    const monthNum = parseInt(monthStr, 10);
    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const forecastMonth = monthNames[monthNum - 1];
    const forecastYear = parseInt(yearStr, 10);

    const existing = await getDemandForecast(forecastMonth, forecastYear);
    if (existing) {
        return existing.forecast_data;
    }
    return null;
}
