import jwt from "jsonwebtoken";
import { env } from "@/config/env";
import { User } from "@/interfaces";

export function formatDateLocal(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function UserDetails(jwtToken: string): User {
    const decodedToken = jwt.verify(jwtToken, env.JWT_SECRET);
    return decodedToken as User;
}

export function getLastMonthsRange(currentDate = new Date(), months: number = 3) {
    let endDate = new Date(currentDate);

    const startDate: Date = new Date(
        currentDate.getFullYear(),
        currentDate.getMonth() - months,
        1
    );
    endDate = new Date(
        currentDate.getFullYear(),
        currentDate.getMonth(), 0
    );

    return {
        startDate: formatDateLocal(startDate),
        endDate: formatDateLocal(endDate)
    };
}

export function getLastTwoFinancialYearsRange(currentDate = new Date()) {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    let startYear;
    if (month < 3) {
        startYear = year - 3;
    } else {
        startYear = year - 2;
    }

    return {
        startDate: new Date(startYear, 3, 1),
        endDate: new Date(currentDate)
    };
}

/**
 * Convert an array of objects to TSV format.
 */
export function toTSV(data: any[], columns?: string[]): string {
    if (!data || data.length === 0) return "(no data)";
    const cols = columns || Object.keys(data[0]);
    const header = cols.join("\t");
    const rows = data.map(row =>
        cols.map(col => {
            const val = row[col];
            if (val === null || val === undefined) return "";
            return String(val).replace(/[\t\n\r]/g, " ");
        }).join("\t")
    );
    return [header, ...rows].join("\n");
}

/**
 * Get month name from month number (1-indexed)
 */
export function getMonthName(month: number): string {
    const months = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];
    return months[month - 1] || "";
}
