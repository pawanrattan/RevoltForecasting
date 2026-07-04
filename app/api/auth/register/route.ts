import { NextRequest, NextResponse } from "next/server";
import { register } from "@/services/auth.service";
import { registerSchema } from "@/utils/zodSchema";
import { error } from "@/utils/error";
import { logger } from "@/utils/logger";

export async function POST(request: NextRequest) {
    try {
        const { name, username, password, department, file_access_names } = await request.json();
        const validation = registerSchema.safeParse({ name, username, password, department, file_access_names });
        if (!validation.success) {
            throw error(validation.error.issues[0].message, 400);
        }
        const token = await register(name, username, password, department, file_access_names);
        return NextResponse.json({ token });
    } catch (error: any) {
        logger.error("Error in registration:", error);
        return NextResponse.json({ error: error.message }, { status: error.status || 500 });
    }
}
