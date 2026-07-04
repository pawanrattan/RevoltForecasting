/**
 * Centralized date configuration for all dashboard periods.
 * Change the offset or logic here to affect ALL API calls across the app.
 */

const formatDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatMonthLabel = (date: Date): string =>
  date.toLocaleString('default', { month: 'short', year: '2-digit' });

// ─── CONFIG: Change this single value to shift "Yesterday" across the app ───
export let YESTERDAY_OFFSET = 1; // days before today (1 = actual yesterday, 3 = 3 days ago)

export function setYesterdayOffset(offset: number) {
  YESTERDAY_OFFSET = offset;
}

export interface DateRange {
  startDate: string;
  endDate: string;
}

export interface SixMonthDateRange {
  months: { startDate: string; endDate: string; label: string }[];
  overallStart: string;
  overallEnd: string;
}

export interface FinancialYearMonthlyRange {
  months: { startDate: string; endDate: string; label: string }[];
  overallStart: string;
  overallEnd: string;
}

/**
 * Returns the formatted "reference date" used as "Yesterday" across the app.
 * This is the single source of truth — insights, overview, funnel all use this.
 */
export function getReferenceDate(): string {
  const today = new Date();
  const ref = new Date(today);
  ref.setDate(today.getDate() - YESTERDAY_OFFSET);
  // const ref = new Date('2026-04-03T00:00:00'); // 2026-04-03

  return formatDate(ref);
}

/**
 * Returns the start of the financial year for a given date.
 * Indian FY starts on 1st April. If the date is before April, FY started previous year.
 */
function getFinancialYearStart(date: Date): Date {
  const year = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return new Date(year, 3, 1); // April 1
}

/**
 * Returns the Pulse Week date range (Saturday to Friday).
 * The range is calculated on Monday and stays fixed for the entire week.
 * On Monday, it returns last-to-last Saturday → last Friday.
 * On other days, it returns the same range that was valid on the most recent Monday.
 */
function getPulseWeekRange(today: Date): DateRange {
  // Find the most recent Monday (or today if it's Monday)
  const dayOfWeek = today.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const daysSinceMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const lastMonday = new Date(today);
  lastMonday.setDate(today.getDate() - daysSinceMonday);

  // From that Monday's perspective, "last Friday" is 3 days before Monday
  const endDate = new Date(lastMonday);
  endDate.setDate(lastMonday.getDate() - 3); // Friday before that Monday

  // "Last-to-last Saturday" is 7 days before that Friday's next day, i.e. 6 days before Friday
  // Saturday → Friday = 7 days. Start = endDate - 6 days
  const startDate = new Date(endDate);
  startDate.setDate(endDate.getDate() - 6); // Saturday (start of that Sat-Fri week)

  return { startDate: formatDate(startDate), endDate: formatDate(endDate) };
}

/**
 * Returns { startDate, endDate } for a given period selection.
 */
export function getDateRange(period: string): DateRange {
  const today = new Date();
  const ref = new Date(today);
  ref.setDate(today.getDate() - YESTERDAY_OFFSET);
  // const ref = new Date('2026-04-03T00:00:00'); // 2026-04-03

  switch (period) {
    case 'Yesterday': {
      const d = formatDate(ref);
      return { startDate: d, endDate: d };
    }
    // case '1 Week': {
    //   const start = new Date(ref);
    //   start.setDate(ref.getDate() - 6); // 7-day window ending on reference date
    //   return { startDate: formatDate(start), endDate: formatDate(ref) };
    // }
    case 'Current Month': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return { startDate: formatDate(start), endDate: getReferenceDate() };
    }
    case 'Last Month': {
      const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const lastDay = new Date(today.getFullYear(), today.getMonth(), 0);
      return { startDate: formatDate(lastMonth), endDate: formatDate(lastDay) };
    }
    // case '6 Months': {
    //   const start = new Date(ref.getFullYear(), ref.getMonth() - 5, 1);
    //   return { startDate: formatDate(start), endDate: formatDate(ref) };
    // }
    case 'Last Financial Year': {
      // Fixed: 1st April 2025 to 31st March 2026
      const fyStart = getFinancialYearStart(today);
      const prevFyStart = new Date(fyStart.getFullYear() - 1, 3, 1); // April 1 of previous FY
      const prevFyEnd = new Date(fyStart.getFullYear(), 2, 31); // March 31 (end of previous FY)
      return { startDate: formatDate(prevFyStart), endDate: formatDate(prevFyEnd) };
    }
    case 'Current Financial Year': {
      // 1st April of current FY to yesterday (ref date)
      const fyStart = getFinancialYearStart(today);
      return { startDate: formatDate(fyStart), endDate: formatDate(ref) };
    }
    case 'Pulse Week': {
      return getPulseWeekRange(today);
    }
    default: {
      const d = formatDate(ref);
      return { startDate: d, endDate: d };
    }
  }
}


/**
 * Returns per-month breakdowns for the 6 Months period (used for bar chart).
 */
export function getSixMonthRanges(): SixMonthDateRange {
  const today = new Date();
  const ref = new Date(today);
  ref.setDate(today.getDate() - YESTERDAY_OFFSET);
  // const ref = new Date('2026-04-03T00:00:00'); // 2026-04-03

  const months: { startDate: string; endDate: string; label: string }[] = [];

  for (let i = 5; i >= 0; i--) {
    const start = new Date(ref.getFullYear(), ref.getMonth() - i, 1);
    const end = new Date(ref.getFullYear(), ref.getMonth() - i + 1, 0); // last day of month
    const actualEnd = i === 0 ? ref : end;
    months.push({
      startDate: formatDate(start),
      endDate: formatDate(actualEnd),
      label: formatMonthLabel(start),
    });
  }

  return {
    months,
    overallStart: months[0].startDate,
    overallEnd: months[months.length - 1].endDate,
  };
}

export interface FourWeekDateRange {
  weeks: { startDate: string; endDate: string; label: string }[];
  overallStart: string;
  overallEnd: string;
}

export function getFourWeekRanges(): FourWeekDateRange {
  const today = new Date();
  const ref = new Date(today);
  ref.setDate(today.getDate() - YESTERDAY_OFFSET);

  const weeks: { startDate: string; endDate: string; label: string }[] = [];

  for (let i = 3; i >= 0; i--) {
    const end = new Date(ref);
    end.setDate(ref.getDate() - i * 7);
    const start = new Date(end);
    start.setDate(end.getDate() - 6);

    let label = "";
    if (i === 0) label = "Current Week";
    else if (i === 1) label = "Last Week";
    else label = `Week -${i}`;

    weeks.push({
      startDate: formatDate(start),
      endDate: formatDate(end),
      label,
    });
  }

  return {
    weeks,
    overallStart: weeks[0].startDate,
    overallEnd: weeks[3].endDate,
  };
}

export interface MonthWiseDateRange {
  weeks: { startDate: string; endDate: string; label: string }[];
  overallStart: string;
  overallEnd: string;
}

export function getMonthWiseRanges(period: string): MonthWiseDateRange {
  const today = new Date();
  let startMonth: number, startYear: number, endLimit: Date;

  if (period === 'Current Month') {
    startMonth = today.getMonth();
    startYear = today.getFullYear();
    endLimit = new Date(getReferenceDate() + 'T00:00:00');
    
    // If "yesterday" is in the previous month, Current Month is effectively empty
    if (endLimit.getMonth() !== startMonth || endLimit.getFullYear() !== startYear) {
      return { weeks: [], overallStart: "", overallEnd: "" };
    }
  } else { // Last Month
    const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    startMonth = lastMonth.getMonth();
    startYear = lastMonth.getFullYear();
    endLimit = new Date(today.getFullYear(), today.getMonth(), 0); // last day of previous month
  }

  const endDay = endLimit.getDate();
  const weeks: { startDate: string; endDate: string; label: string }[] = [];
  const weekDefinitions = [
    { start: 1, end: 7 },
    { start: 8, end: 15 },
    { start: 16, end: 23 },
    { start: 24, end: 31 }
  ];

  for (let i = 0; i < weekDefinitions.length; i++) {
    const def = weekDefinitions[i];
    if (def.start > endDay) break;

    const sDay = def.start;
    const eDay = Math.min(def.end, endDay);
    
    weeks.push({
      startDate: formatDate(new Date(startYear, startMonth, sDay)),
      endDate: formatDate(new Date(startYear, startMonth, eDay)),
      label: `Week ${i + 1}`
    });

    if (eDay === endDay) break;
  }

  return {
    weeks,
    overallStart: weeks[0]?.startDate || "",
    overallEnd: weeks[weeks.length - 1]?.endDate || ""
  };
}

/**
 * Returns month-wise date ranges for a financial year (April → March).
 * - For 'Current Financial Year': returns months from April up to (current date - 1 day).
 *   If the current month has started, it includes data up to yesterday.
 * - For 'Last Financial Year': returns all 12 months (April → March) with full month ranges.
 */
export function getFinancialYearMonthlyRanges(period: string): FinancialYearMonthlyRange {
  const today = new Date();
  const ref = new Date(today);
  ref.setDate(today.getDate() - YESTERDAY_OFFSET); // reference date (yesterday)

  const fyStart = getFinancialYearStart(today);
  const isCurrentFY = period === 'Current Financial Year';

  // Determine the FY start year
  const fyStartYear = isCurrentFY ? fyStart.getFullYear() : fyStart.getFullYear() - 1;

  const months: { startDate: string; endDate: string; label: string }[] = [];
  const monthNames = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];

  for (let i = 0; i < 12; i++) {
    // April is month index 3 (0-based), so April of fyStartYear = new Date(fyStartYear, 3, 1)
    const monthIndex = (3 + i) % 12; // 3,4,5,6,7,8,9,10,11,0,1,2
    const year = (3 + i) >= 12 ? fyStartYear + 1 : fyStartYear;

    const startOfMonth = new Date(year, monthIndex, 1);
    const endOfMonth = new Date(year, monthIndex + 1, 0); // last day of month

    if (isCurrentFY) {
      // For current FY, stop if the month hasn't started yet relative to reference date
      if (startOfMonth > ref) break;

      // If this is the current month (same month/year as ref), cap end at reference date
      let actualEnd: Date;
      if (startOfMonth.getFullYear() === ref.getFullYear() && startOfMonth.getMonth() === ref.getMonth()) {
        actualEnd = ref;
      } else {
        actualEnd = endOfMonth;
      }

      const labelYear = year.toString().slice(-2);
      months.push({
        startDate: formatDate(startOfMonth),
        endDate: formatDate(actualEnd),
        label: `${monthNames[i]} '${labelYear}`,
      });
    } else {
      // Last Financial Year: all 12 months fully
      const labelYear = year.toString().slice(-2);
      months.push({
        startDate: formatDate(startOfMonth),
        endDate: formatDate(endOfMonth),
        label: `${monthNames[i]} '${labelYear}`,
      });
    }
  }

  return {
    months,
    overallStart: months[0]?.startDate || "",
    overallEnd: months[months.length - 1]?.endDate || "",
  };
}
