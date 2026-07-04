/**
 * Production forecast prompt for Gemini
 */
export function getProductionForecastPrompt(
    forecastMonthName: string,
    forecastYear: number,
    productionTSV: string
): string {
    return `You are an AI production forecasting engine for Revolt Motors (EV two-wheeler manufacturer, India).

TARGET FORECAST: ${forecastMonthName} ${forecastYear}

INSTRUCTIONS:
1. Analyze historical bike production data to predict next month's production for each model.
2. Use Time-Series analysis (trend/seasonality) + Seasonal Patterns.
3. Return forecast for EVERY bike model present in the data.
4. For each model, provide:
   - name: the bike model name
   - value: predicted production quantity for ${forecastMonthName} ${forecastYear}
   - thought_process: explain your reasoning, approach, and which data points influenced your prediction
5. All values must be realistic integers derived from historical patterns.

BIKE PRODUCTION HISTORY (TSV):
${productionTSV}
`;
}
