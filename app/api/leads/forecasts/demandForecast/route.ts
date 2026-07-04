import { NextRequest, NextResponse } from "next/server";
import { getDemandForecastByDate } from "@/services/forecastDataServices";

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = request.nextUrl;
        const date = searchParams.get("date") || "";

        if (!date) {
            return NextResponse.json({ error: "date query parameter is required" }, { status: 400 });
        }

        const parsedDate = new Date(date);
        if (isNaN(parsedDate.getTime())) {
            return NextResponse.json({ error: "Invalid date format. Use YYYY-MM-DD" }, { status: 400 });
        }

        const forecast = await getDemandForecastByDate(date);
        return NextResponse.json(forecast);
    } catch (error) {
        console.error("Error fetching demand forecast:", error);
        return NextResponse.json({ error: "Failed to fetch demand forecast" }, { status: 500 });
    }
}
