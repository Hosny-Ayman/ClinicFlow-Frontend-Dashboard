import { DayOfWeek } from '@/app/shared/enums/DayOfWeek';

export enum ScheduleType {
    Closed = 0,
    Open24Hours = 1,
    Custom = 2
}

export const MINUTES_PER_DAY = 1440;
export const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;

export interface SchedulePeriodFormItem {
    id?: number;
    startTime: string;
    endTime: string;
    endDayOffset: 0 | 1;
}

export interface DayScheduleInput {
    day: DayOfWeek;
    scheduleType: ScheduleType;
    periods: SchedulePeriodFormItem[];
}

export interface WeekInterval {
    startMinute: number;
    endMinute: number;
    sourceDay: DayOfWeek;
}

export const ARABIC_DAY_LABELS: Record<DayOfWeek, string> = {
    [DayOfWeek.Sunday]: 'الأحد',
    [DayOfWeek.Monday]: 'الإثنين',
    [DayOfWeek.Tuesday]: 'الثلاثاء',
    [DayOfWeek.Wednesday]: 'الأربعاء',
    [DayOfWeek.Thursday]: 'الخميس',
    [DayOfWeek.Friday]: 'الجمعة',
    [DayOfWeek.Saturday]: 'السبت'
};

export const ORDERED_DAYS_OF_WEEK: DayOfWeek[] = [
    DayOfWeek.Sunday,
    DayOfWeek.Monday,
    DayOfWeek.Tuesday,
    DayOfWeek.Wednesday,
    DayOfWeek.Thursday,
    DayOfWeek.Friday,
    DayOfWeek.Saturday
];

export function parseTimeToMinutes(timeStr: string | null | undefined): number | null {
    if (!timeStr) return null;
    const parts = timeStr.trim().split(':');
    if (parts.length < 2) return null;
    const hours = Number(parts[0]);
    const minutes = Number(parts[1]);
    if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return hours * 60 + minutes;
}

export function formatTimeForInput(timeStr: string | null | undefined, fallback = '09:00'): string {
    if (!timeStr) return fallback;
    const trimmed = timeStr.trim();
    if (trimmed.length >= 5) {
        return trimmed.substring(0, 5);
    }
    return fallback;
}

export function formatTimeForApi(timeStr: string): string {
    const clean = formatTimeForInput(timeStr, '00:00');
    return `${clean}:00`;
}

export function computeEndDayOffset(startTime: string, endTime: string): 0 | 1 {
    const startMin = parseTimeToMinutes(startTime);
    const endMin = parseTimeToMinutes(endTime);
    if (startMin === null || endMin === null) return 0;
    return endMin < startMin ? 1 : 0;
}

export function getPeriodDurationMinutes(startTime: string, endTime: string, endDayOffset: 0 | 1): number {
    const startMin = parseTimeToMinutes(startTime);
    const endMin = parseTimeToMinutes(endTime);
    if (startMin === null || endMin === null) return 0;
    return endDayOffset * MINUTES_PER_DAY + endMin - startMin;
}

export function isValidPeriod(startTime: string, endTime: string, endDayOffset: 0 | 1): boolean {
    const startMin = parseTimeToMinutes(startTime);
    const endMin = parseTimeToMinutes(endTime);
    if (startMin === null || endMin === null) return false;
    if (startMin === endMin) return false;
    if (endDayOffset === 0) return endMin > startMin;
    if (endDayOffset === 1) return endMin < startMin;
    return false;
}

export function formatTimeTo12HourAr(timeStr: string | null | undefined): string {
    const min = parseTimeToMinutes(timeStr);
    if (min === null) return '--:--';
    const hours24 = Math.floor(min / 60);
    const mins = min % 60;
    const suffix = hours24 >= 12 ? 'م' : 'ص';
    const hours12 = hours24 % 12 || 12;
    return `${hours12}:${mins.toString().padStart(2, '0')} ${suffix}`;
}

export function formatDurationAr(totalMinutes: number): string {
    if (totalMinutes <= 0) return '0 د';
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    if (hours > 0 && mins > 0) return `${hours} س و ${mins} د`;
    if (hours > 0) return `${hours} ${hours === 1 ? 'ساعة' : hours === 2 ? 'ساعتان' : hours <= 10 ? 'ساعات' : 'ساعة'}`;
    return `${mins} دقيقة`;
}

function expandToWeekIntervals(day: DayScheduleInput): WeekInterval[] {
    if (day.scheduleType === ScheduleType.Closed) {
        return [];
    }

    const baseMinute = day.day * MINUTES_PER_DAY;

    if (day.scheduleType === ScheduleType.Open24Hours) {
        return [{ startMinute: baseMinute, endMinute: baseMinute + MINUTES_PER_DAY, sourceDay: day.day }];
    }

    const result: WeekInterval[] = [];
    for (const period of day.periods) {
        if (!isValidPeriod(period.startTime, period.endTime, period.endDayOffset)) continue;

        const startMin = parseTimeToMinutes(period.startTime)!;
        const duration = getPeriodDurationMinutes(period.startTime, period.endTime, period.endDayOffset);
        const absStart = baseMinute + startMin;
        const absEnd = absStart + duration;

        if (absEnd <= MINUTES_PER_WEEK) {
            result.push({ startMinute: absStart, endMinute: absEnd, sourceDay: day.day });
        } else {
            result.push({ startMinute: absStart, endMinute: MINUTES_PER_WEEK, sourceDay: day.day });
            const overflow = absEnd - MINUTES_PER_WEEK;
            if (overflow > 0) {
                result.push({ startMinute: 0, endMinute: overflow, sourceDay: day.day });
            }
        }
    }

    return result;
}

export function mergeWeekIntervals(days: DayScheduleInput[]): { startMinute: number; endMinute: number }[] {
    const raw = days
        .flatMap((d) => expandToWeekIntervals(d))
        .map((x) => ({ startMinute: x.startMinute, endMinute: x.endMinute }))
        .sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);

    if (raw.length === 0) return [];

    const merged: { startMinute: number; endMinute: number }[] = [raw[0]];
    for (let i = 1; i < raw.length; i++) {
        const prev = merged[merged.length - 1];
        const curr = raw[i];
        if (curr.startMinute <= prev.endMinute) {
            prev.endMinute = Math.max(prev.endMinute, curr.endMinute);
        } else {
            merged.push({ ...curr });
        }
    }

    return merged;
}

function areIntervalsContained(
    candidate: WeekInterval[],
    allowedMerged: { startMinute: number; endMinute: number }[]
): boolean {
    if (candidate.length === 0) return true;
    if (allowedMerged.length === 0) return false;

    for (const seg of candidate) {
        const covered = allowedMerged.some(
            (container) => container.startMinute <= seg.startMinute && container.endMinute >= seg.endMinute
        );
        if (!covered) return false;
    }
    return true;
}

export function validateWeeklySchedule(
    days: DayScheduleInput[],
    minDurationMinutes: number,
    clinicDays?: DayScheduleInput[]
): Map<DayOfWeek, string[]> {
    const errors = new Map<DayOfWeek, string[]>();

    const addError = (day: DayOfWeek, message: string) => {
        const existing = errors.get(day) ?? [];
        if (!existing.includes(message)) {
            existing.push(message);
            errors.set(day, existing);
        }
    };

    // 1. Per-period structural & duration checks
    for (const day of days) {
        if (day.scheduleType !== ScheduleType.Custom) continue;

        if (!day.periods || day.periods.length === 0) {
            addError(day.day, 'يجب إضافة فترة عمل واحدة على الأقل أو إغلاق اليوم.');
            continue;
        }

        day.periods.forEach((p, idx) => {
            const startMin = parseTimeToMinutes(p.startTime);
            const endMin = parseTimeToMinutes(p.endTime);

            if (startMin === null || endMin === null) {
                addError(day.day, `الفترة ${idx + 1}: يرجى تحديد وقت البدء والانتهاء بشكل صحيح.`);
                return;
            }

            if (startMin === endMin) {
                addError(
                    day.day,
                    `الفترة ${idx + 1}: لا يمكن أن يتطابق وقت البدء والانتهاء. استخدم خيار "مفتوح 24 ساعة" أو عدّل الأوقات.`
                );
                return;
            }

            if (!isValidPeriod(p.startTime, p.endTime, p.endDayOffset)) {
                addError(day.day, `الفترة ${idx + 1}: نطاق الوقت غير صالح.`);
                return;
            }

            const duration = getPeriodDurationMinutes(p.startTime, p.endTime, p.endDayOffset);
            if (minDurationMinutes > 0 && duration < minDurationMinutes) {
                addError(
                    day.day,
                    `الفترة ${idx + 1}: مدة العمل (${formatDurationAr(duration)}) أقصر من مدة الموعد بالعيادة (${minDurationMinutes} دقيقة).`
                );
            }
        });
    }

    // 2. Circular week-wide overlap check
    const allIntervals = days
        .flatMap((d) => expandToWeekIntervals(d))
        .sort((a, b) => a.startMinute - b.startMinute || a.endMinute - b.endMinute);

    for (let i = 1; i < allIntervals.length; i++) {
        const prev = allIntervals[i - 1];
        const curr = allIntervals[i];
        if (curr.startMinute < prev.endMinute) {
            if (prev.sourceDay === curr.sourceDay) {
                addError(curr.sourceDay, 'توجد فترات عمل متداخلة داخل هذا اليوم.');
            } else {
                addError(
                    prev.sourceDay,
                    `امتداد فترة العمل المسائية يتداخل مع ساعات عمل يوم ${ARABIC_DAY_LABELS[curr.sourceDay]}.`
                );
                addError(
                    curr.sourceDay,
                    `بداية العمل تتداخل مع امتداد ساعات عمل يوم ${ARABIC_DAY_LABELS[prev.sourceDay]}.`
                );
            }
        }
    }

    // 3. Optional Doctor ⊆ Clinic containment check
    if (clinicDays && clinicDays.length > 0) {
        const mergedClinic = mergeWeekIntervals(clinicDays);
        for (const day of days) {
            if (day.scheduleType === ScheduleType.Closed) continue;

            const clinicDay = clinicDays.find((c) => c.day === day.day);
            if (!clinicDay || clinicDay.scheduleType === ScheduleType.Closed) {
                addError(day.day, 'العيادة مغلقة في هذا اليوم، لا يمكن تفعيل دوام للطبيب.');
                continue;
            }

            if (day.scheduleType === ScheduleType.Open24Hours && clinicDay.scheduleType !== ScheduleType.Open24Hours) {
                addError(day.day, 'لا يمكن تفعيل 24 ساعة للطبيب لأن العيادة لا تعمل 24 ساعة في هذا اليوم.');
                continue;
            }

            const dayIntervals = expandToWeekIntervals(day);
            if (!areIntervalsContained(dayIntervals, mergedClinic)) {
                addError(day.day, 'فترات عمل الطبيب (بما فيها الامتداد لليوم التالي) تتجاوز ساعات عمل العيادة المعتمدة.');
            }
        }
    }

    return errors;
}
