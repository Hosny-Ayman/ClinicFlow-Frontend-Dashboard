import { DayOfWeek } from '@/app/shared/enums/DayOfWeek';
import { ScheduleType } from '@/app/shared/utils/schedule-interval.util';

export interface ClinicWorkingPeriodDto {
    id?: number;
    openTime: string;
    closeTime: string;
    endDayOffset: 0 | 1;
}

export interface ClinicWorkingDayDto {
    id?: number;
    day: DayOfWeek;
    scheduleType: ScheduleType;
    periods: ClinicWorkingPeriodDto[];
}

export interface GetAllWorkingHoursAndDays {
    appointmentDurationInMinutes: number;
    days: ClinicWorkingDayDto[];
}
