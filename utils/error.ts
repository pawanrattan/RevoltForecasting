export const error = (message: string, status: number) => {
    const err = new Error(message) as any;
    err.status = status;
    return err;
};
