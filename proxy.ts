import { NextRequest, NextResponse } from "next/server";
import { validateLogin } from "@/services/auth.service";

export async function proxy(request: NextRequest) {
    try {
        const token = request.headers.get("Authorization")?.split(" ")[1];
        if (!token) {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }
        const decodedToken = await validateLogin(token);
        if (decodedToken != null) {
            return NextResponse.next();
        } else {
            return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
        }
    } catch (error) {
        return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }
}
export const config = {
    matcher: ["/api/q/:path*", "/api/leads/:path*", "/api/facebook/:path*"]
}