import pool from "@/lib/db";
import { RowDataPacket } from "mysql2";

export async function fetchSixMonthRetailData(startDate: string, endDate: string) {
    const query = `
        SELECT 
            MONTH(s.invoicedate) AS month,
            YEAR(s.invoicedate) AS year,
            statex as state,
            COUNT(s.invoicedate) AS count,
            oemmodel as model,
            colorcode as color
        FROM revolt_retail s
        WHERE s.invoicedate >= ?
          AND s.invoicedate <= ?
        GROUP BY MONTH(s.invoicedate), YEAR(s.invoicedate), oemmodel, colorcode, statex
        ORDER BY YEAR(s.invoicedate) DESC, MONTH(s.invoicedate) DESC, statex DESC;
    `;
    const [rows] = await pool.execute<RowDataPacket[]>(query, [startDate, endDate]);
    return rows;
}

export async function saveDemandForecast(forecastMonth: string, forecastYear: number, forecastData: any) {
    const query = `
        INSERT INTO demand_forecast (forecast_month, forecast_year, forecast_data)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE forecast_data = VALUES(forecast_data), created_at = CURRENT_TIMESTAMP;
    `;
    await pool.execute(query, [forecastMonth, forecastYear, JSON.stringify(forecastData)]);
}

export async function getDemandForecast(forecastMonth: string, forecastYear: number) {
    const query = `
        SELECT forecast_data, created_at FROM demand_forecast
        WHERE forecast_month = ? AND forecast_year = ?;
    `;
    const [rows] = await pool.execute<RowDataPacket[]>(query, [forecastMonth, forecastYear]);
    if (rows.length > 0) {
        return { forecast_data: rows[0].forecast_data, created_at: rows[0].created_at };
    }
    return null;
}

export async function fetchAllRetailData() {
    const query = `
        SELECT 
            MONTH(s.invoicedate) AS month,
            YEAR(s.invoicedate) AS year,
            statex AS state,
            COUNT(s.invoicedate) AS count,
            oemmodel AS model,
            colorcode AS color
        FROM revolt_retail s
        GROUP BY MONTH(s.invoicedate), YEAR(s.invoicedate), oemmodel, colorcode, statex
        ORDER BY YEAR(s.invoicedate) DESC, MONTH(s.invoicedate) DESC, statex DESC;
    `;
    const [rows] = await pool.execute<RowDataPacket[]>(query);
    return rows;
}

export async function fetchMonthlyTotalSales() {
    const query = `
        SELECT 
            YEAR(invoicedate) AS year,
            MONTH(invoicedate) AS month,
            COUNT(*) AS sales
        FROM revolt_retail
        GROUP BY YEAR(invoicedate), MONTH(invoicedate)
        ORDER BY YEAR(invoicedate) DESC, MONTH(invoicedate) DESC;
    `;
    const [rows] = await pool.execute<RowDataPacket[]>(query);
    return rows;
}

export async function fetchRegistrationData(startDate: string, endDate: string) {
    const query = `
        SELECT year, month, SUM(vehicle_count) AS count 
        FROM registration_data 
        WHERE STR_TO_DATE(CONCAT(year, '-', month, '-01'), '%Y-%b-%d') >= ?
          AND STR_TO_DATE(CONCAT(year, '-', month, '-01'), '%Y-%b-%d') <= ?
        GROUP BY year, month
        ORDER BY year, FIELD(month, 'JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC');
    `;
    const [rows] = await pool.execute<RowDataPacket[]>(query, [startDate, endDate]);
    return rows;
}
