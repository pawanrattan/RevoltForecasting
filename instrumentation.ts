export async function register() {
    if (process.env.NEXT_RUNTIME === 'nodejs') {
        const { startForecastJobs } = await import('./services/ForecastScheduler.service');
        const { startSparePartForecastJobs } = await import('./services/SparePartForecastScheduler.service');
        const { startWarehouseStockJobs } = await import('./services/WarehouseStockScheduler.service');

        startForecastJobs();
        startSparePartForecastJobs();
        startWarehouseStockJobs();
    }
}
