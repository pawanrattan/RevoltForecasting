import { Type, Schema } from "@google/genai";

/**
 * Schema for production forecast response
 */
export const productionForecastSchema: Schema = {
    type: Type.OBJECT,
    properties: {
        forecast_period: {
            type: Type.OBJECT,
            properties: {
                month: { type: Type.STRING },
                year: { type: Type.INTEGER }
            },
            required: ["month", "year"]
        },
        production_forecasts: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    name: { type: Type.STRING, description: "Bike model name" },
                    value: { type: Type.INTEGER, description: "Predicted production quantity for next month" },
                    thought_process: { type: Type.STRING, description: "Reasoning behind this prediction" },
                },
                required: ["name", "value", "thought_process"]
            }
        }
    },
    required: ["forecast_period", "production_forecasts"]
};
