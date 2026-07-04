import { NextResponse } from "next/server";
import { fetchAllRetailData } from "@/repository/ForecastDataRepository";

export async function GET() {
    try {
        const retailData = await fetchAllRetailData();
        return NextResponse.json(retailData);
    } catch (error) {
        console.error("Error fetching all retail data:", error);
        return NextResponse.json({ error: "Failed to fetch retail data" }, { status: 500 });
    }
}
