import { NextRequest, NextResponse } from "next/server";
import { getDemandForecastByDate } from "@/services/forecastDataServices";
import { logger } from "@/utils/logger";

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const date = searchParams.get("date");

        if (!date) {
            return NextResponse.json({ error: "date parameter is required (YYYY-MM-DD)" }, { status: 400 });
        }

        const forecast = await getDemandForecastByDate(date);

        if (!forecast) {
            return NextResponse.json({ success: true, data: null, message: "No forecast found for this date" });
        }

        return NextResponse.json({ success: true, data: forecast });
    } catch (error: any) {
        logger.error("API /api/forecasts/demand failed:", error);
        return NextResponse.json(
            { success: false, error: error.message || "Internal Server Error" },
            { status: 500 }
        );
    }
}
