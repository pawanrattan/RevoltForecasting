import { saveSparePartForecast } from '@/repository/SparePartForecastRepository';
import { generateSparePartForecast } from '@/services/geminiSparePartForecastService';
import { getSparePartForecastData } from '@/services/sparePartDataService';
import { formatDateLocal } from '@/utils/commonHelper';
import { logger } from '@/utils/logger';
import cron from 'node-cron';

/**
 * Generates spare part demand forecast for next month and saves to DB.
 * Runs on the 1st of every month at 10:00 AM.
 */
export const runSparePartForecastTask = async () => {
    try {
        logger.info("SparePartForecastScheduler: Starting spare part demand forecast generation...");

        const now = new Date();
        const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const forecastDate = formatDateLocal(nextMonth);

        const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        const forecastMonthName = monthNames[nextMonth.getMonth()];
        const forecastYear = nextMonth.getFullYear();

        logger.info(`SparePartForecastScheduler: Generating forecast for ${forecastMonthName} ${forecastYear}`);

        const forecastData = await getSparePartForecastData();
        const sparePartForecast = await generateSparePartForecast(forecastData, forecastDate);

        if (!sparePartForecast || sparePartForecast.error) {
            logger.error("SparePartForecastScheduler: Forecast generation returned no data or error:", sparePartForecast);
            return;
        }

        await saveSparePartForecast(forecastMonthName, forecastYear, sparePartForecast);

        logger.info(`SparePartForecastScheduler: Forecast for ${forecastMonthName} ${forecastYear} saved successfully.`);
    } catch (error) {
        logger.error("SparePartForecastScheduler: Error generating spare part forecast:", error);
    }
};

// Schedule at 10:00 AM on the 1st of every month
const scheduledSparePartForecastTask = cron.schedule('0 10 1 * *', () => {
    logger.info('SparePartForecastScheduler: Running monthly spare part demand forecast job');
    runSparePartForecastTask().catch(logger.error);
});

export const startSparePartForecastJobs = () => {
    logger.info("SparePartForecastScheduler: Initializing spare part forecast cron jobs...");
    scheduledSparePartForecastTask.start();
};
