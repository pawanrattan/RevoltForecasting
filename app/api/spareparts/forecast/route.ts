import { NextRequest, NextResponse } from "next/server";
import { sparePartApiData } from "@/services/sparePartDataService";
import { logger } from "@/utils/logger";

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const month = searchParams.get("month") || new Date().toLocaleString('en-US', { month: 'long' });
        const year = parseInt(searchParams.get("year") || String(new Date().getFullYear()));

        const data = await sparePartApiData(month, year);
        return NextResponse.json({ success: true, data });
    } catch (error: any) {
        logger.error("API /api/spareparts/forecast failed:", error);
        return NextResponse.json(
            { success: false, error: error.message || "Internal Server Error" },
            { status: 500 }
        );
    }
}
