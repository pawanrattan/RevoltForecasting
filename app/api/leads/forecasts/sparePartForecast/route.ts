import { runSparePartForecastTask } from "@/services/SparePartForecastScheduler.service";
import { sparePartApiData } from "@/services/sparePartDataService";
import { NextRequest, NextResponse } from "next/server";

// GET - Retrieve stored spare part forecast for a given month/year
export async function GET(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const date = searchParams.get("date"); // format: YYYY-MM-DD

        if (!date) {
            return NextResponse.json({ error: "date query parameter is required (YYYY-MM-DD)" }, { status: 400 });
        }

        const [yearStr, monthStr] = date.split("-");
        const monthNum = parseInt(monthStr, 10);
        const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        const forecastMonth = monthNames[monthNum - 1];
        const forecastYear = parseInt(yearStr, 10);

        const result = await sparePartApiData(forecastMonth, forecastYear);

        if (result) {
            return NextResponse.json({
                success: true,
                data:result
            });
        }

        return NextResponse.json({ success: false, message: "No forecast found for the given period" }, { status: 404 });
    } catch (error: any) {
        return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
    }
}

// POST - Manually trigger spare part forecast generation
export async function POST() {
    try {
        await runSparePartForecastTask();
        return NextResponse.json({ success: true, message: "Spare part forecast generation triggered successfully" });
    } catch (error: any) {
        return NextResponse.json({ error: error.message || "Failed to generate forecast" }, { status: 500 });
    }
}
