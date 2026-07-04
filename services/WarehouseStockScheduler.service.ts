import cron from 'node-cron';
import { fetchAllAvailableStock, saveWarehouseSnapshot } from '@/repository/SparePartForecastRepository';
import { logger } from '@/utils/logger';

/**
 * Fetches warehouse stock from MSSQL (SAP) and saves a monthly snapshot to MySQL.
 */
export const syncWarehouseStockSnapshot = async () => {
    try {
        const now = new Date();
        const currentMonth = now.toLocaleString('en-US', { month: 'long' });
        const currentYear = now.getFullYear();

        logger.info(`WarehouseStockScheduler: Fetching warehouse stock for ${currentMonth}-${currentYear}...`);

        const warehouseData = await fetchAllAvailableStock();
        await saveWarehouseSnapshot(currentMonth, currentYear, warehouseData);

        logger.info(`WarehouseStockScheduler: Snapshot saved. Items: ${warehouseData.length}`);
    } catch (error) {
        logger.error("WarehouseStockScheduler: Error during warehouse stock sync:", error);
    }
};

// Schedule at 06:00 AM on the 1st of every month
const scheduledWarehouseTask = cron.schedule('0 6 1 * *', () => {
    logger.info('WarehouseStockScheduler: Running monthly warehouse stock snapshot job');
    syncWarehouseStockSnapshot().catch(logger.error);
});

export const startWarehouseStockJobs = () => {
    logger.info("WarehouseStockScheduler: Initializing warehouse stock cron jobs...");
    scheduledWarehouseTask.start();
};
