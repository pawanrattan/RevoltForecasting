import { callGemini } from "@/lib/gemini";
import { productionForecastSchema } from "@/lib/schemas";
import { getProductionForecastPrompt } from "@/lib/prompts";
import { toTSV, getMonthName } from "@/utils/commonHelper";
import { fetchBomByBikeName } from "@/repository/SparePartForecastRepository";
import { logger } from "@/utils/logger";

interface SparePartForecastInput {
    productionData: any[];
}

/**
 * Generate AI-powered production forecast using Gemini.
 */
export async function generateSparePartForecast(forecastData: SparePartForecastInput, date: string) {
    const now = new Date(date);
    const forecastMonth = now.getMonth() + 1;
    const forecastYear = now.getFullYear();
    const forecastMonthName = getMonthName(forecastMonth);

    const { productionData } = forecastData;
    const productionTSV = toTSV(productionData, ["yearr", "monthh", "model_name", "month"]);

    const prompt = getProductionForecastPrompt(forecastMonthName, forecastYear, productionTSV);

    const promptSizeKB = (Buffer.byteLength(prompt, 'utf8') / 1024).toFixed(1);
    logger.info(`[Production Forecast] Prompt size: ${promptSizeKB} KB | Production rows: ${productionData.length}`);

    const aiResult = await callGemini({
        modelId: 3,
        prompt,
        schema: productionForecastSchema,
        systemInstruction: "You are a production forecasting engine. Analyze historical bike production data to predict next month's production per model. Return JSON with name, value (integer quantity), and thought_process explaining your reasoning.",
    });

    if (!aiResult) {
        return { error: "No production forecast generated" };
    }

    return aiResult;
}

/**
 * Process AI production forecast into spare part demand.
 */
export async function calculateSparePartDemand(productionForecasts: { name: string; value: number; thought_process: string }[]) {
    const sparePartDemand: {
        component_code: string;
        component_description: string;
        fg_description: string;
        component_qty: number;
        predicted_demand: number;
    }[] = [];

    for (const forecast of productionForecasts) {
        const bomComponents = await fetchBomByBikeName(forecast.name);

        if (!bomComponents || bomComponents.length === 0) {
            logger.warn(`No BOM found for bike model: ${forecast.name}`);
            continue;
        }

        for (const component of bomComponents) {
            sparePartDemand.push({
                component_code: component["Component Code"],
                component_description: component["Component Description"],
                fg_description: component["FG Description"],
                component_qty: component["Component Qty"],
                predicted_demand: Math.round(component["Component Qty"] * forecast.value),
            });
        }
    }

    return sparePartDemand;
}
