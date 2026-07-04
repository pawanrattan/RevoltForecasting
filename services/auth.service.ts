import { findUserByUserName, createUser } from "@/repository/UserRepository";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { env } from "@/config/env";
import { error } from "@/utils/error";

export const login = async (username: string, password: string, department: string) => {
    const user = await findUserByUserName(username, department);
    if (!user) {
        throw error("User not found", 404);
    }
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
        throw error("Invalid username or password", 401);
    }
    if (department !== user.department) {
        throw error("Invalid department", 401);
    }
    const token = jwt.sign({ id: user.id, username: user.username, department: user.department }, env.JWT_SECRET, { expiresIn: "1h" });
    return token;
};

export const register = async (name: string, username: string, password: string, department: string, file_access_names?: string) => {
    const user = await findUserByUserName(username, department);
    if (user) {
        throw error("User already exists", 400);
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    const userId = await createUser(name, username, hashedPassword, department, file_access_names);
    const token = jwt.sign({ id: userId }, env.JWT_SECRET, { expiresIn: "1h" });
    return token;
};

export const validateLogin = async (token: string) => {
    try {
        const decodedToken = jwt.verify(token, env.JWT_SECRET);
        return decodedToken;
    } catch {
        return null;
    }
};
