import { z } from "zod";

const loginSchema = z.object({
    username: z.string().min(1, "Username is required"),
    password: z.string().min(1, "Password is required"),
    department: z.string().min(1, "Department is required"),
});

const registerSchema = z.object({
    name: z.string().min(1, "Name is required"),
    username: z.string().min(1, "Username is required"),
    password: z.string().min(1, "Password is required"),
    department: z.string().min(1, "Department is required"),
    file_access_names: z.string().optional(),
});

export { loginSchema, registerSchema };
