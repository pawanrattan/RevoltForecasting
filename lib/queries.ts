// ─── Warehouse Wise Inventory ────────────────────────────────────────────────

export const WAREHOUSE_WISE_INVENTORY = `
SELECT
    T0.ItemCode,
    T0.ItemName AS [Description],
    T1.ItmsGrpNam AS [Item Group],
    T2.WhsCode AS [Warehouse Code],
    T3.WhsName AS [Warehouse Name],
    CAST(T2.OnHand AS DECIMAL(19,2)) AS [Warehouse Qty],
    CAST(T2.IsCommited AS DECIMAL(19,2)) AS [Committed Qty],
    CAST(T2.OnOrder AS DECIMAL(19,2)) AS [On Order Qty],
    CAST(
        T2.OnHand - T2.IsCommited + T2.OnOrder
        AS DECIMAL(19,2)
    ) AS [Available Qty]
FROM OITW T2 WITH (NOLOCK)
INNER JOIN OITM T0 WITH (NOLOCK)
    ON T0.ItemCode = T2.ItemCode
INNER JOIN OITB T1 WITH (NOLOCK)
    ON T1.ItmsGrpCod = T0.ItmsGrpCod
INNER JOIN OWHS T3 WITH (NOLOCK)
    ON T3.WhsCode = T2.WhsCode
WHERE
    T2.OnHand <> 0 
    AND T1.ItmsGrpNam = 'Raw Material' 
    AND T3.WhsCode IN ('RM','Accept','QC')
ORDER BY
    T0.ItemCode,
    T2.WhsCode
`;

// ─── Open PO Report ──────────────────────────────────────────────────────────

export const OPEN_PO_REPORT = `
SELECT
    T0.DocNum,
    T0.DocDate,
    T0.DocCur,
    T0.DocStatus,
    T0.CardCode,
    T0.CardName,
    T1.SeriesName,
    T1.Remark AS [Series Remark],
    T2.LineNum + 1 AS [Line No],
    T2.ItemCode,
    T2.Dscription,
    T2.FreeTxt,
    T2.Quantity AS [PO Qty],
    T2.OpenQty,
    T2.Price,
    T2.LineTotal,
    (T2.OpenQty * T2.Price) AS [Open Value],
    T2.ShipDate AS [Delivery Date]
FROM OPOR T0 WITH (NOLOCK)
INNER JOIN NNM1 T1 WITH (NOLOCK)
    ON T0.Series = T1.Series
INNER JOIN POR1 T2 WITH (NOLOCK)
    ON T0.DocEntry = T2.DocEntry
WHERE
    T0.DocStatus = 'O'
    AND T2.OpenQty > 0
ORDER BY
    T0.DocDate,
    T0.DocNum
`;

// ─── Consumption Report ──────────────────────────────────────────────────────

export const CONSUMPTION_REPORT = `
SELECT
    T0.ItemCode AS [Item Code],
    T2.ItmsGrpNam AS [Item Group],
    YEAR(T0.DocDate) AS [Year],
    MONTH(T0.DocDate) AS [Month],
    SUM(CASE
            WHEN T0.TransType = 60
            AND T0.ApplObj = 202
            THEN T0.OutQty
            ELSE 0
        END) AS [Production Demand]
FROM OINM T0 WITH (NOLOCK)
INNER JOIN OITM T1 WITH (NOLOCK)
    ON T0.ItemCode = T1.ItemCode
INNER JOIN OITB T2 WITH (NOLOCK)
    ON T1.ItmsGrpCod = T2.ItmsGrpCod
WHERE
    T0.DocDate >= DATEADD(YEAR,-2,GETDATE()) AND
    T2.ItmsGrpNam = 'Raw Material' 
    AND T0.OutQty > 0
    AND (
        T0.TransType = 15
        OR (
            T0.TransType = 60
            AND T0.ApplObj IN (-1,202)
        )
    )
GROUP BY
    T0.ItemCode,
    T2.ItmsGrpNam,
    YEAR(T0.DocDate),
    MONTH(T0.DocDate)
ORDER BY
    T0.ItemCode,
    [Year],
    [Month]
`;

// ─── BOM – Production ────────────────────────────────────────────────────────

export const BOM_PRODUCTION = `
SELECT
    T0.Name AS [FG Description],
    T1.Code AS [Item Code],
    T1.Quantity AS [Component Qty]
FROM OITT T0 WITH (NOLOCK)
INNER JOIN ITT1 T1 WITH (NOLOCK)
    ON T1.Father = T0.Code`;

export const BOM_BY_BIKE_NAME = `
SELECT
    T0.Name AS [FG Description],
    T1.Code AS [Component Code],
    T1.ItemName AS [Component Description],
    T1.Quantity AS [Component Qty],
    T1.IssueMthd AS [Issue Method]
FROM OITT T0
INNER JOIN ITT1 T1
    ON T1.Father = T0.Code
WHERE T0.Name = @bikeName

UNION

SELECT
    T0.Name AS [FG Description],
    T1.Code AS [Component Code],
    T1.ItemName AS [Component Description],
    T1.Quantity AS [Component Qty],
    T1.IssueMthd AS [Issue Method]
FROM OITT T0
INNER JOIN ITT1 T1
    ON T1.Father = T0.Code
WHERE T0.Name = 'Semi Finished ' + @bikeName;
`;

export const productionBikeNumber = `
SELECT year(receipt_date) as yearr, month(receipt_date) as monthh, description as model_name, count(*) as month 
FROM revolt_production 
WHERE year(receipt_date) IN (2024,2025,2026) 
GROUP BY yearr, monthh, description 
ORDER BY yearr, monthh, description;
`;

// ─── BOM Pivot – All RV Bikes ────────────────────────────────────────────────

export const BOM_PIVOT_RV_BIKES = `
DECLARE @Columns NVARCHAR(MAX);
DECLARE @SelectColumns NVARCHAR(MAX);
DECLARE @SQL NVARCHAR(MAX);

SELECT @Columns = STUFF((
    SELECT ',' + QUOTENAME(Name)
    FROM (SELECT DISTINCT Name FROM OITT WHERE Name LIKE '%RV%') B
    ORDER BY Name
    FOR XML PATH(''), TYPE
).value('.', 'NVARCHAR(MAX)'), 1, 1, '');

SELECT @SelectColumns = STUFF((
    SELECT ',ISNULL(' + QUOTENAME(Name) + ',0) AS ' + QUOTENAME(Name)
    FROM (SELECT DISTINCT Name FROM OITT WHERE Name LIKE '%RV%') B
    ORDER BY Name
    FOR XML PATH(''), TYPE
).value('.', 'NVARCHAR(MAX)'), 1, 1, '');

SET @SQL = '
SELECT
    [Part No],
    [Part Description],' + @SelectColumns + '
FROM (
    SELECT
        T0.Name AS BikeName,
        T1.Code AS [Part No],
        T2.ItemName AS [Part Description],
        T1.Quantity AS [BOM Qty]
    FROM OITT T0
    INNER JOIN ITT1 T1 ON T1.Father = T0.Code
    INNER JOIN OITM T2 ON T2.ItemCode = T1.Code
    WHERE T0.Name LIKE ''%RV%''
) AS SourceData
PIVOT (
    SUM([BOM Qty])
    FOR BikeName IN (' + @Columns + ')
) AS PivotTable
ORDER BY [Part No], [Part Description];';

EXEC sp_executesql @SQL;
`;

// ─── Production Plan – Bike-wise Monthly Breakdown ───────────────────────────

export const PRODUCTION_PLAN_MONTHLY = `
SELECT
    b.bike_name,
    SUM(CASE WHEN p.plan_year=2026 AND p.plan_month=4 THEN p.planned_quantity ELSE 0 END) AS \`Apr-26\`,
    SUM(CASE WHEN p.plan_year=2026 AND p.plan_month=5 THEN p.planned_quantity ELSE 0 END) AS \`May-26\`,
    SUM(CASE WHEN p.plan_year=2026 AND p.plan_month=6 THEN p.planned_quantity ELSE 0 END) AS \`Jun-26\`,
    SUM(CASE WHEN p.plan_year=2026 AND p.plan_month=7 THEN p.planned_quantity ELSE 0 END) AS \`Jul-26\`,
    SUM(CASE WHEN p.plan_year=2026 AND p.plan_month=8 THEN p.planned_quantity ELSE 0 END) AS \`Aug-26\`,
    SUM(CASE WHEN p.plan_year=2026 AND p.plan_month=9 THEN p.planned_quantity ELSE 0 END) AS \`Sep-26\`,
    SUM(CASE WHEN p.plan_year=2026 AND p.plan_month=10 THEN p.planned_quantity ELSE 0 END) AS \`Oct-26\`,
    SUM(CASE WHEN p.plan_year=2026 AND p.plan_month=11 THEN p.planned_quantity ELSE 0 END) AS \`Nov-26\`,
    SUM(CASE WHEN p.plan_year=2026 AND p.plan_month=12 THEN p.planned_quantity ELSE 0 END) AS \`Dec-26\`,
    SUM(CASE WHEN p.plan_year=2027 AND p.plan_month=1 THEN p.planned_quantity ELSE 0 END) AS \`Jan-27\`,
    SUM(CASE WHEN p.plan_year=2027 AND p.plan_month=2 THEN p.planned_quantity ELSE 0 END) AS \`Feb-27\`,
    SUM(CASE WHEN p.plan_year=2027 AND p.plan_month=3 THEN p.planned_quantity ELSE 0 END) AS \`Mar-27\`,
    SUM(p.planned_quantity) AS Total
FROM bike b
LEFT JOIN production_plan p
    ON b.bike_id = p.bike_id
GROUP BY b.bike_id, b.bike_name
ORDER BY b.bike_id;
`;
