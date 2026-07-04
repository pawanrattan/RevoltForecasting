import { NextRequest, NextResponse } from "next/server";
import { login } from "@/services/auth.service";
import { loginSchema } from "@/utils/zodSchema";
import { logger } from "@/utils/logger";

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const validation = loginSchema.safeParse(body);
        if (!validation.success) {
            return NextResponse.json({ error: validation.error.issues[0].message }, { status: 400 });
        }
        const { username, password, department } = validation.data;

        const token = await login(username, password, department.toLocaleLowerCase());
        return NextResponse.json({ token });
    } catch (error: any) {
        logger.error("Error in login:", error);
        return NextResponse.json({ error: error.message }, { status: error.status || 500 });
    }
}
