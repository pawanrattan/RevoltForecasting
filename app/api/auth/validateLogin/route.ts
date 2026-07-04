import { validateLogin } from "@/services/auth.service";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
    try {

        const token = request.headers.get("Authorization")?.split(" ")[1];
        if (!token) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }
        const decodedToken = await validateLogin(token);
        if (decodedToken != null) {
            return NextResponse.json({ message: "Authorized" }, { status: 200 });
        }
        return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

    } catch (error) {
        return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }
}