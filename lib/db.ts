import mysql from "mysql2/promise";
import sql from "mssql";
import { env } from "@/config/env";

// ─── MySQL Connection Pool ───────────────────────────────────────────────────

const mysqlPool = mysql.createPool({
    host: env.DB_HOST,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
});

// ─── MSSQL Connection Pool ───────────────────────────────────────────────────

const mssqlConfig: sql.config = {
    user: env.MSSQL_USER,
    password: env.MSSQL_PASSWORD,
    database: env.MSSQL_DB_NAME,
    server: env.MSSQL_HOST,
    port: parseInt(env.MSSQL_PORT || "1433"),
    requestTimeout: 120000,
    connectionTimeout: 30000,
    pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000,
    },
    options: {
        encrypt: false,
        trustServerCertificate: true,
    },
};

let mssqlPool: sql.ConnectionPool | null = null;

export async function getMssqlPool(): Promise<sql.ConnectionPool> {
    if (!mssqlPool) {
        mssqlPool = await sql.connect(mssqlConfig);
    }
    return mssqlPool;
}

// ─── MSSQL Query Helper ──────────────────────────────────────────────────────

export interface MssqlParam {
    name: string;
    type?: sql.ISqlTypeFactoryWithNoParams | sql.ISqlTypeFactoryWithLength | sql.ISqlTypeFactoryWithScale | sql.ISqlTypeFactoryWithPrecisionScale;
    value: unknown;
}

export async function executeMssqlQuery<T = Record<string, unknown>>(
    query: string,
    params?: MssqlParam[]
): Promise<T[]> {
    const pool = await getMssqlPool();
    const request = pool.request();

    if (params?.length) {
        for (const param of params) {
            if (param.type) {
                request.input(param.name, param.type, param.value);
            } else {
                request.input(param.name, param.value);
            }
        }
    }

    const result = await request.query(query);
    return result.recordset as T[];
}

// ─── Exports ─────────────────────────────────────────────────────────────────

export { mysqlPool };
export default mysqlPool;
