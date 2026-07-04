import type { Metadata } from "next";

export const metadata: Metadata = {
    title: "Revolt Inventory Management",
    description: "Spare Part Inventory & Sales Forecasting System",
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="en">
            <body>{children}</body>
        </html>
    );
}
