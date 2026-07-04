import { GoogleGenAI, Type, Schema } from "@google/genai";
import { env } from "@/config/env";
import { logger } from "@/utils/logger";
import * as fs from "fs";
import * as path from "path";

const genAI = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

function loadFestivalCalendar(): string {
    try {
        const festivalsPath = path.join(process.cwd(), "festivals_india.txt");
        return fs.readFileSync(festivalsPath, "utf-8");
    } catch {
        return "";
    }
}

function getMonthName(month: number): string {
    const months = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];
    return months[month - 1] || "";
}

interface ForecastDataInput {
    retailData: any[];
    lastYearRetailData: any[];
    registrationData: any[];
    monthlyTotalSales: any[];
}

const scenarioSalesSchema: Schema = {
    type: Type.OBJECT,
    properties: {
        bear: { type: Type.INTEGER, description: "Pessimistic scenario sales count" },
        base: { type: Type.INTEGER, description: "Most likely scenario sales count" },
        bull: { type: Type.INTEGER, description: "Optimistic scenario sales count" }
    },
    required: ["bear", "base", "bull"]
};

const forecastResponseSchema: Schema = {
    type: Type.OBJECT,
    properties: {
        prediction_model: { type: Type.STRING },
        forecast_period: {
            type: Type.OBJECT,
            properties: { month: { type: Type.STRING }, year: { type: Type.INTEGER } },
            required: ["month", "year"]
        },
        total_forecasted_sales: {
            type: Type.OBJECT,
            properties: {
                bear: { type: Type.INTEGER },
                base: { type: Type.INTEGER },
                bull: { type: Type.INTEGER },
                explanation: { type: Type.STRING }
            },
            required: ["bear", "base", "bull", "explanation"]
        },
        last_year_sales: {
            type: Type.OBJECT,
            properties: { value: { type: Type.INTEGER }, explanation: { type: Type.STRING } },
            required: ["value", "explanation"]
        },
        yoy_growth_percentage: {
            type: Type.OBJECT,
            properties: { value: { type: Type.NUMBER }, explanation: { type: Type.STRING } },
            required: ["value", "explanation"]
        },
        mom_growth_percentage: {
            type: Type.OBJECT,
            properties: { value: { type: Type.NUMBER }, explanation: { type: Type.STRING } },
            required: ["value", "explanation"]
        },
        yoy_growth_revolt_sales: {
            type: Type.OBJECT,
            properties: { value: { type: Type.NUMBER }, explanation: { type: Type.STRING } },
            required: ["value", "explanation"]
        },
        mom_growth_percentage_revolt_sales: {
            type: Type.OBJECT,
            properties: { value: { type: Type.NUMBER }, explanation: { type: Type.STRING } },
            required: ["value", "explanation"]
        },
        festival_impact_multiplier: {
            type: Type.OBJECT,
            properties: { value: { type: Type.NUMBER }, explanation: { type: Type.STRING } },
            required: ["value", "explanation"]
        },
        upcoming_festivals: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    name: { type: Type.STRING },
                    expected_impact: { type: Type.STRING },
                    affected_regions: { type: Type.ARRAY, items: { type: Type.STRING } }
                },
                required: ["name", "expected_impact", "affected_regions"]
            }
        },
        state_wise_forecast: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    state: { type: Type.STRING },
                    forecasted_sales: scenarioSalesSchema,
                    last_year_sales: { type: Type.INTEGER },
                    growth_trend: { type: Type.STRING },
                    confidence_level: { type: Type.STRING },
                    explanation: { type: Type.STRING }
                },
                required: ["state", "forecasted_sales", "last_year_sales", "growth_trend", "confidence_level", "explanation"]
            }
        },
        model_wise_forecast: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    model: { type: Type.STRING },
                    forecasted_sales: scenarioSalesSchema,
                    last_year_sales: { type: Type.INTEGER },
                    market_share_percentage: { type: Type.NUMBER },
                    growth_trend: { type: Type.STRING },
                    explanation: { type: Type.STRING }
                },
                required: ["model", "forecasted_sales", "last_year_sales", "market_share_percentage", "growth_trend", "explanation"]
            }
        },
        color_wise_forecast: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    color: { type: Type.STRING },
                    forecasted_sales: scenarioSalesSchema,
                    last_year_sales: { type: Type.INTEGER },
                    popularity_rank: { type: Type.INTEGER },
                    demand_trend: { type: Type.STRING },
                    explanation: { type: Type.STRING }
                },
                required: ["color", "forecasted_sales", "last_year_sales", "popularity_rank", "demand_trend", "explanation"]
            }
        },
        model_color_combinations: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    model: { type: Type.STRING },
                    color: { type: Type.STRING },
                    forecasted_sales: scenarioSalesSchema,
                    last_year_sales: { type: Type.INTEGER },
                    percentage_of_model_total: { type: Type.NUMBER },
                    explanation: { type: Type.STRING }
                },
                required: ["model", "color", "forecasted_sales", "last_year_sales", "percentage_of_model_total", "explanation"]
            }
        },
        recommended_production_quantities: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    model: { type: Type.STRING },
                    color: { type: Type.STRING },
                    recommended_quantity: scenarioSalesSchema,
                    buffer_stock_percentage: { type: Type.NUMBER },
                    priority: { type: Type.STRING },
                    explanation: { type: Type.STRING }
                },
                required: ["model", "color", "recommended_quantity", "buffer_stock_percentage", "priority", "explanation"]
            }
        },
        confidence_score: {
            type: Type.OBJECT,
            properties: { value: { type: Type.NUMBER }, explanation: { type: Type.STRING } },
            required: ["value", "explanation"]
        },
        key_assumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
        risk_factors: { type: Type.ARRAY, items: { type: Type.STRING } }
    },
    required: [
        "prediction_model", "forecast_period", "total_forecasted_sales", "last_year_sales",
        "yoy_growth_percentage", "mom_growth_percentage", "yoy_growth_revolt_sales",
        "mom_growth_percentage_revolt_sales", "festival_impact_multiplier", "upcoming_festivals",
        "state_wise_forecast", "model_wise_forecast", "color_wise_forecast",
        "model_color_combinations", "recommended_production_quantities",
        "confidence_score", "key_assumptions", "risk_factors"
    ]
};

/**
 * Generate AI-powered demand forecast using Gemini.
 */
export async function generateDemandForecast(forecastData: ForecastDataInput, date: string) {
    const now = new Date(date);
    const forecastMonth = now.getMonth() + 1;
    const forecastYear = now.getFullYear();
    const forecastMonthName = getMonthName(forecastMonth);

    const festivalCalendar = loadFestivalCalendar();
    const { retailData, lastYearRetailData, registrationData, monthlyTotalSales } = forecastData;

    const modelColorMap = new Map<string, Set<string>>();
    [...retailData, ...lastYearRetailData].forEach((r: any) => {
        const model = (r?.model ?? "").toString().trim();
        const color = (r?.color ?? "").toString().trim();
        if (!model || !color) return;
        if (!modelColorMap.has(model)) modelColorMap.set(model, new Set<string>());
        modelColorMap.get(model)!.add(color);
    });

    const modelColorCatalogue = Array.from(modelColorMap.entries()).map(([model, colors]) => ({
        model,
        colors: Array.from(colors).sort(),
    }));
    const totalModels = modelColorCatalogue.length;
    const totalCombinations = modelColorCatalogue.reduce((sum, m) => sum + m.colors.length, 0);

    const prompt = `You are an AI demand forecasting engine for Revolt Motors (EV two-wheeler company in India).

TARGET FORECAST MONTH: ${forecastMonthName} ${forecastYear}

REVOLT MOTORS MONTHLY TOTAL SALES:
${JSON.stringify(monthlyTotalSales, null, 2)}

HISTORICAL SALES DATA (Last 3 months current year):
${JSON.stringify(retailData, null, 2)}

HISTORICAL SALES DATA (Last year same period):
${JSON.stringify(lastYearRetailData, null, 2)}

REGISTRATION DATA (EV industry):
${JSON.stringify(registrationData, null, 2)}

MODEL + COLOR CATALOGUE (${totalModels} models, ${totalCombinations} combinations):
${JSON.stringify(modelColorCatalogue, null, 2)}

FESTIVAL CALENDAR:
${festivalCalendar}

Generate complete demand forecast with bear/base/bull scenarios for ${forecastMonthName} ${forecastYear}.`;

    try {
        const response = await genAI.models.generateContent({
            model: "gemini-3.1-pro-preview",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: forecastResponseSchema,
                systemInstruction: "You are an expert AI demand forecasting engine for automobile/EV sales in India. Return ONLY valid JSON matching the schema."
            }
        });

        if (response.usageMetadata) {
            logger.info(`[Demand Forecast] Tokens → Prompt: ${response.usageMetadata.promptTokenCount}, Completion: ${response.usageMetadata.candidatesTokenCount}, Total: ${response.usageMetadata.totalTokenCount}`);
        }

        if (response.text) {
            return JSON.parse(response.text);
        }
        return { error: "No forecast generated" };
    } catch (error) {
        logger.error("Error generating AI demand forecast:", error);
        throw new Error("Failed to generate AI demand forecast");
    }
}
