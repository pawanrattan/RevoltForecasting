import { NextResponse } from "next/server";
import { getBomStockWithProductionPlan } from "@/services/sparePartDataService";
import { logger } from "@/utils/logger";

export async function GET() {
    try {
        const data = await getBomStockWithProductionPlan();
        return NextResponse.json({ success: true, data });
    } catch (error: any) {
        logger.error("API /api/spareparts/bom-stock failed:", error);
        return NextResponse.json(
            { success: false, error: error.message || "Internal Server Error" },
            { status: 500 }
        );
    }
}
