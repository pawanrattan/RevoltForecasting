export interface User {
    id: number;
    name: string;
    username: string;
    password: string;
    department: string;
    file_access_names?: string;
}

export interface GeminiModel {
    id: string;
    name: string;
}
