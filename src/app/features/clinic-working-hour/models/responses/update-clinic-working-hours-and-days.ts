import { ClinicWorkingDayDto } from '../requests/get-all-working-hours-and-days';

export interface UpdateClinicWorkingHoursAndDays {
    appointmentDurationInMinutes: number;
    days: ClinicWorkingDayDto[];
}
