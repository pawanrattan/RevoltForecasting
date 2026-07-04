import { z } from "zod";
import { logger } from "@/utils/logger";

const envSchema = z.object({
    // MySQL
    DB_HOST: z.string().min(1),
    DB_USER: z.string().min(1),
    DB_PASSWORD: z.string().min(1),
    DB_NAME: z.string().min(1),
    // MSSQL
    MSSQL_HOST: z.string().min(1),
    MSSQL_USER: z.string().min(1),
    MSSQL_PASSWORD: z.string().min(1),
    MSSQL_DB_NAME: z.string().min(1),
    MSSQL_PORT: z.string().optional().default("1433"),
    // Other
    GEMINI_API_KEY: z.string().min(1),
    JWT_SECRET: z.string().min(1),
    NODE_ENV: z.enum(["development", "production", "test"]),
});

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
    logger.error("❌ Invalid environment variables", _env.error.flatten().fieldErrors);
    throw new Error("Invalid environment variables");
}

export const env = _env.data;
