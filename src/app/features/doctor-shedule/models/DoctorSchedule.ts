import { DayOfWeek } from '@/app/shared/enums/DayOfWeek';

export interface DoctorSchedulePeriod {
    id?: number;
    startTime: string;
    endTime: string;
    endDayOffset: 0 | 1;
}

export interface DoctorSchedule {
    id?: number;
    dayOfWeek: DayOfWeek;
    isAvailable: boolean;
    is24Hours: boolean;
    periods: DoctorSchedulePeriod[];
}
