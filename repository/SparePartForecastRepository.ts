import pool from "@/lib/db";
import { getMssqlPool } from "@/lib/db";
import { RowDataPacket } from "mysql2";
import {
    CONSUMPTION_REPORT,
    BOM_PRODUCTION,
    productionBikeNumber,
    WAREHOUSE_WISE_INVENTORY,
    BOM_BY_BIKE_NAME,
    BOM_PIVOT_RV_BIKES,
    PRODUCTION_PLAN_MONTHLY
} from "@/lib/queries";

// ─── Fetch Consumption Report from MSSQL (SAP B1) ───────────────────────────

export async function fetchConsumptionReport() {
    const mssqlPool = await getMssqlPool();
    const result = await mssqlPool.request().query(CONSUMPTION_REPORT);
    return result.recordset;
}

// ─── Fetch BOM Production from MSSQL (SAP B1) ───────────────────────────────

export async function fetchBomProduction() {
    const mssqlPool = await getMssqlPool();
    const result = await mssqlPool.request().query(BOM_PRODUCTION);
    return result.recordset;
}

// ─── Fetch Production Bike Numbers from MySQL ────────────────────────────────

export async function fetchProductionBikeNumbers() {
    const [rows] = await pool.execute<RowDataPacket[]>(productionBikeNumber);
    return rows;
}

// ─── Fetch All Distinct Item Codes from Consumption Data ─────────────────────

export async function fetchAllItemCodes() {
    const mssqlPool = await getMssqlPool();
    const result = await mssqlPool.request().query(`
        SELECT DISTINCT
            T0.ItemCode AS [Item Code],
            T1.ItemName AS [Item Name]
        FROM OINM T0 WITH (NOLOCK)
        INNER JOIN OITM T1 WITH (NOLOCK)
            ON T0.ItemCode = T1.ItemCode
        INNER JOIN OITB T2 WITH (NOLOCK)
            ON T1.ItmsGrpCod = T2.ItmsGrpCod
        WHERE
            T2.ItmsGrpNam = 'Raw Material'
            AND T0.OutQty > 0
        ORDER BY T0.ItemCode
    `);
    return result.recordset;
}

// ─── Fetch Warehouse Inventory from MSSQL ────────────────────────────────────

export async function fetchAllAvailableStock() {
    const mssqlPool = await getMssqlPool();
    const result = await mssqlPool.request().query(WAREHOUSE_WISE_INVENTORY);
    return result.recordset;
}

// ─── Fetch BOM Pivot for all RV Bikes from MSSQL ────────────────────────────

export async function fetchBomPivotRvBikes() {
    const mssqlPool = await getMssqlPool();
    const result = await mssqlPool.request().query(BOM_PIVOT_RV_BIKES);
    return result.recordset;
}

// ─── Fetch BOM Components by Bike Name from MSSQL ───────────────────────────

export async function fetchBomByBikeName(bikeName: string) {
    const mssqlPool = await getMssqlPool();
    const result = await mssqlPool.request()
        .input('bikeName', bikeName)
        .query(BOM_BY_BIKE_NAME);
    return result.recordset;
}

// ─── Save Spare Part Forecast to MySQL ───────────────────────────────────────

export async function saveSparePartForecast(forecastMonth: string, forecastYear: number, forecastData: any) {
    const query = `
        INSERT INTO spare_part_forecast (forecast_month, forecast_year, forecast_data)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE forecast_data = VALUES(forecast_data), created_at = CURRENT_TIMESTAMP;
    `;
    await pool.execute(query, [forecastMonth, forecastYear, JSON.stringify(forecastData)]);
}

// ─── Get Spare Part Forecast from MySQL ──────────────────────────────────────

export async function getSparePartForecast(forecastMonth: string, forecastYear: number) {
    const query = `
        SELECT forecast_data, created_at FROM spare_part_forecast
        WHERE forecast_month = ? AND forecast_year = ?;
    `;
    const [rows] = await pool.execute<RowDataPacket[]>(query, [forecastMonth, forecastYear]);
    if (rows.length > 0) {
        return { forecast_data: rows[0].forecast_data, created_at: rows[0].created_at };
    }
    return null;
}

// ─── Fetch Production Plan Monthly from MySQL ────────────────────────────────

export async function fetchProductionPlanMonthly() {
    const [rows] = await pool.execute<RowDataPacket[]>(PRODUCTION_PLAN_MONTHLY);
    return rows;
}

// ─── Warehouse Stock Monthly Snapshot (MySQL) ────────────────────────────────

export async function getWarehouseSnapshot(snapshotMonth: string, snapshotYear: number) {
    const query = `
        SELECT stock_data FROM warehouse_stock_snapshot
        WHERE snapshot_month = ? AND snapshot_year = ?
        LIMIT 1;
    `;
    const [rows] = await pool.execute<RowDataPacket[]>(query, [snapshotMonth, snapshotYear]);
    if (rows.length > 0) {
        return rows[0].stock_data;
    }
    return null;
}

export async function saveWarehouseSnapshot(snapshotMonth: string, snapshotYear: number, stockData: any) {
    const query = `
        INSERT INTO warehouse_stock_snapshot (snapshot_month, snapshot_year, stock_data)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE stock_data = VALUES(stock_data), created_at = CURRENT_TIMESTAMP;
    `;
    await pool.execute(query, [snapshotMonth, snapshotYear, JSON.stringify(stockData)]);
}

// ─── Fetch BOM Procurement Plan from MySQL ───────────────────────────────────

export async function fetchBomProcurementPlan() {
    const query = `
        SELECT item_code, inventory_level, moq, supplier_name
        FROM bom_procurement_plan;
    `;
    const [rows] = await pool.execute<RowDataPacket[]>(query);
    return rows;
}
