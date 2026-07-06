import {
    fetchProductionBikeNumbers,
    getSparePartForecast,
    fetchAllAvailableStock,
    fetchBomPivotRvBikes,
    fetchProductionPlanMonthly,
    getWarehouseSnapshot,
    fetchBomProcurementPlan
} from "@/repository/SparePartForecastRepository";
import { logger } from "@/utils/logger";
import { calculateSparePartDemand } from "./geminiSparePartForecastService";

/**
 * Fetches all data needed for spare part demand forecasting.
 */
export async function getSparePartForecastData() {
    logger.info("SparePartDataService: Fetching all data for spare part forecast...");

    const [productionData] = await Promise.all([
        fetchProductionBikeNumbers(),
    ]);

    return { productionData };
}

// In-memory cache for sparePartApiData
let sparePartApiCache: {
    data: { forecastData: any; availableStock: any; predictedSpareData: any } | null;
    key: string;
    expiry: number;
} = { data: null, key: "", expiry: 0 };

const CACHE_TTL_MS = 120_000; // 2 minutes

export async function sparePartApiData(forecastMonth: string, forecastYear: number) {
    const cacheKey = `${forecastMonth}-${forecastYear}`;
    const now = Date.now();

    if (sparePartApiCache.data && sparePartApiCache.key === cacheKey && now < sparePartApiCache.expiry) {
        logger.info("SparePartDataService: Returning cached sparePartApiData");
        return sparePartApiCache.data;
    }

    const [forecastData, availableStock] = await Promise.all([
        getSparePartForecast(forecastMonth, forecastYear),
        fetchAllAvailableStock(),
    ]);

    const productionForecasts = forecastData?.forecast_data?.production_forecasts ?? [];
    const predictedSpareData = await calculateSparePartDemand(productionForecasts);

    const result = { forecastData, availableStock, predictedSpareData };
    sparePartApiCache = { data: result, key: cacheKey, expiry: now + CACHE_TTL_MS };

    return result;
}

/**
 * Fetches BOM pivot data and maps each part with warehouse quantity from monthly snapshot
 * and procurement plan data (inventory level, MOQ, supplier).
 */
export async function getBomWithWarehouseStock() {
    logger.info("SparePartDataService: Fetching BOM pivot + warehouse stock + procurement plan...");

    const now = new Date();
    const currentMonth = now.toLocaleString('en-US', { month: 'long' });
    const currentYear = now.getFullYear();

    const [bomPivotData, warehouseSnapshot, procurementPlan] = await Promise.all([
        fetchBomPivotRvBikes(),
        getWarehouseSnapshot(currentMonth, currentYear),
        fetchBomProcurementPlan(),
    ]);

    let warehouseData: any[] = [];
    if (warehouseSnapshot) {
        warehouseData = typeof warehouseSnapshot === 'string'
            ? JSON.parse(warehouseSnapshot)
            : warehouseSnapshot;
        logger.info(`SparePartDataService: Using warehouse snapshot for ${currentMonth}-${currentYear}`);
    } else {
        logger.warn(`SparePartDataService: No warehouse snapshot found for ${currentMonth}-${currentYear}. Stock will show 0.`);
    }

    const warehouseMap = new Map<string, {
        warehouseQty: number;
        committedQty: number;
        onOrderQty: number;
        availableQty: number;
    }>();

    for (const row of warehouseData) {
        const itemCode = row["ItemCode"] as string;
        const existing = warehouseMap.get(itemCode);

        if (existing) {
            existing.warehouseQty += Number(row["Warehouse Qty"] ?? 0);
            existing.committedQty += Number(row["Committed Qty"] ?? 0);
            existing.onOrderQty += Number(row["On Order Qty"] ?? 0);
            existing.availableQty += Number(row["Available Qty"] ?? 0);
        } else {
            warehouseMap.set(itemCode, {
                warehouseQty: Number(row["Warehouse Qty"] ?? 0),
                committedQty: Number(row["Committed Qty"] ?? 0),
                onOrderQty: Number(row["On Order Qty"] ?? 0),
                availableQty: Number(row["Available Qty"] ?? 0),
            });
        }
    }

    // Build procurement plan lookup map by item_code
    const procurementMap = new Map<string, {
        inventoryLevel: number;
        moq: number;
        supplierName: string;
    }>();

    for (const row of procurementPlan) {
        procurementMap.set(row.item_code, {
            inventoryLevel: Number(row.inventory_level ?? 0),
            moq: Number(row.moq ?? 0),
            supplierName: row.supplier_name ?? '',
        });
    }

    logger.info(`SparePartDataService: Procurement plan loaded. Total items: ${procurementMap.size}`);

    const result = bomPivotData.map((bomRow: any) => {
        const partNo = bomRow["Part No"] as string;
        const stock = warehouseMap.get(partNo);
        const procurement = procurementMap.get(partNo);

        return {
            ...bomRow,
            "Warehouse Qty": stock?.warehouseQty ?? 0,
            "Committed Qty": stock?.committedQty ?? 0,
            "On Order Qty": stock?.onOrderQty ?? 0,
            "Available Qty": stock?.availableQty ?? 0,
            "Inventory Level": procurement?.inventoryLevel ?? 0,
            "MOQ": procurement?.moq ?? 0,
            "Supplier Name": procurement?.supplierName ?? '',
        };
    });

    logger.info(`SparePartDataService: BOM pivot mapped with stock + procurement. Total parts: ${result.length}`);
    return result;
}

/**
 * Fetches the monthly production plan (bike-wise) from MySQL.
 */
export async function getProductionPlanData() {
    logger.info("SparePartDataService: Fetching production plan monthly data...");
    const data = await fetchProductionPlanMonthly();
    logger.info(`SparePartDataService: Production plan fetched. Rows: ${data.length}`);
    return data;
}

/**
 * Combined service: fetches BOM with warehouse stock + production plan.
 */
export async function getBomStockWithProductionPlan() {
    logger.info("SparePartDataService: Fetching BOM stock + production plan...");

    const [bomStock, productionPlan] = await Promise.all([
        getBomWithWarehouseStock(),
        getProductionPlanData(),
    ]);

    return { bomStock, productionPlan };
}
