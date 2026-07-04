import { NextRequest, NextResponse } from "next/server";
import { getForecastData } from "@/services/forecastDataServices";

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = request.nextUrl;
        const date = searchParams.get("date") || "";

        if (!date) {
            return NextResponse.json({ error: "date query parameter is required" }, { status: 400 });
        }

        const forecastData = await getForecastData(date);
        return NextResponse.json(forecastData);
    } catch (error) {
        console.error("Error fetching forecast data:", error);
        return NextResponse.json({ error: "Failed to fetch forecast data" }, { status: 500 });
    }
}
