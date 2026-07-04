import cron from 'node-cron';
import { logger } from '@/utils/logger';
import { getForecastData } from '@/services/forecastDataServices';
import { generateDemandForecast } from '@/services/geminiForecastingService';
import { saveDemandForecast } from '@/repository/ForecastDataRepository';
import { formatDateLocal } from '@/utils/commonHelper';

/**
 * Generates demand forecast for next month and saves to DB.
 * Runs on the 20th of every month.
 */
export const runDemandForecastTask = async () => {
    try {
        logger.info("ForecastScheduler: Starting demand forecast generation...");

        const todaydate = new Date();
        const now = new Date(todaydate.getFullYear(), todaydate.getMonth() - 1, 1);
        const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const forecastDate = formatDateLocal(nextMonth);

        const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        const forecastMonthName = monthNames[nextMonth.getMonth()];
        const forecastYear = nextMonth.getFullYear();

        logger.info(`ForecastScheduler: Generating forecast for ${forecastMonthName} ${forecastYear}`);

        const forecastData = await getForecastData(forecastDate);
        const demandForecast = await generateDemandForecast(forecastData, forecastDate);

        await saveDemandForecast(forecastMonthName, forecastYear, demandForecast);

        logger.info(`ForecastScheduler: Forecast for ${forecastMonthName} ${forecastYear} saved successfully.`);
    } catch (error) {
        logger.error("ForecastScheduler: Error generating demand forecast:", error);
    }
};

// Schedule at 10:00 AM on the 20th of every month
const scheduledForecastTask = cron.schedule('0 10 20 * *', () => {
    logger.info('ForecastScheduler: Running monthly demand forecast job (20th of month)');
    runDemandForecastTask().catch(logger.error);
});

export const startForecastJobs = () => {
    logger.info("ForecastScheduler: Initializing forecast cron jobs...");
    scheduledForecastTask.start();
};
