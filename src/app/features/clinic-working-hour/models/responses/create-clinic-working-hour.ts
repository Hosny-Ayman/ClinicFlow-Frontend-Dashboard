import { ClinicWorkingDayDto } from '../requests/get-all-working-hours-and-days';

export interface CreateClinicWorkingHour {
    appointmentDurationInMinutes: number;
    days: ClinicWorkingDayDto[];
}
