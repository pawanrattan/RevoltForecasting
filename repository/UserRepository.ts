import pool from "@/lib/db";
import { RowDataPacket, ResultSetHeader } from "mysql2";
import { User } from "@/interfaces";

interface UserRow extends User, RowDataPacket {}

export async function findUserByUserName(
    username: string,
    department: string
): Promise<User | null> {
    const [rows] = await pool.query<UserRow[]>(
        "SELECT name, username, password, department FROM users WHERE username = ? AND department = ?",
        [username, department]
    );

    const user = rows[0];
    if (!user) return null;

    return {
        id: user.id,
        password: user.password,
        name: user.name,
        username: user.username,
        department: user.department,
    };
}

export async function createUser(
    name: string,
    username: string,
    password: string,
    department: string,
    file_access_names?: string
): Promise<number> {
    const [result] = await pool.query<ResultSetHeader>(
        "INSERT INTO users (username, password, department, name) VALUES (?, ?, ?, ?)",
        [username, password, department, name]
    );

    return result.insertId;
}
