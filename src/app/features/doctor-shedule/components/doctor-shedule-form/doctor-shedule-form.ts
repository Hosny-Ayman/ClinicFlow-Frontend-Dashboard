import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { forkJoin } from 'rxjs';
import { extractApiErrorMessage } from '@/app/core/models/api-response';
import { NotificationService } from '@/app/core/services/notification.service';
import { ClinicWorkingDayDto } from '@/app/features/clinic-working-hour/models/requests/get-all-working-hours-and-days';
import { ClinicWorkingHoursAndDaysService } from '@/app/features/clinic-working-hour/services/clinic-working-hours-and-days.service';
import { DayOfWeek } from '@/app/shared/enums/DayOfWeek';
import {
    ARABIC_DAY_LABELS,
    computeEndDayOffset,
    DayScheduleInput,
    formatDurationAr,
    formatTimeForApi,
    formatTimeForInput,
    formatTimeTo12HourAr,
    getPeriodDurationMinutes,
    ORDERED_DAYS_OF_WEEK,
    SchedulePeriodFormItem,
    ScheduleType,
    validateWeeklySchedule
} from '@/app/shared/utils/schedule-interval.util';
import { DoctorSchedule } from '../../models/DoctorSchedule';
import { DoctorSheduleServices } from '../../services/doctor-shedule.service';

interface DoctorDayScheduleUI {
    id?: number;
    dayOfWeek: DayOfWeek;
    dayName: string;
    isAvailable: boolean;
    is24Hours: boolean;
    periods: SchedulePeriodFormItem[];
    clinicScheduleType: ScheduleType;
    clinicPeriods: SchedulePeriodFormItem[];
}

@Component({
    selector: 'app-doctor-shedule-form',
    standalone: true,
    imports: [CommonModule, FormsModule, ToggleSwitch],
    templateUrl: './doctor-shedule-form.html',
    styleUrl: './doctor-shedule-form.scss'
})
export class DoctorSheduleForm implements OnInit {
    private readonly route = inject(ActivatedRoute);
    private readonly scheduleService = inject(DoctorSheduleServices);
    private readonly clinicWorkingHourService = inject(ClinicWorkingHoursAndDaysService);
    private readonly notificationService = inject(NotificationService);
    private readonly cdr = inject(ChangeDetectorRef);

    userId: number | null = null;
    loading = true;
    saving = false;
    serverError: string | null = null;
    clinicConfigured = true;
    appointmentDurationInMinutes = 30;

    readonly ScheduleType = ScheduleType;

    schedules: DoctorDayScheduleUI[] = [];
    dayErrors = new Map<DayOfWeek, string[]>();

    ngOnInit(): void {
        const idParam = this.route.snapshot.paramMap.get('id');
        if (idParam) {
            this.userId = Number(idParam);
            this.loadClinicHoursAndSchedules();
        } else {
            this.loading = false;
        }
    }

    get availableDaysCount(): number {
        return this.schedules.filter((d) => d.isAvailable).length;
    }

    get vacationDaysCount(): number {
        return this.schedules.filter((d) => !d.isAvailable).length;
    }

    get totalPeriodsCount(): number {
        return this.schedules.reduce((sum, d) => {
            if (!d.isAvailable) return sum;
            return sum + (d.is24Hours ? 1 : d.periods.length);
        }, 0);
    }

    get hasValidationErrors(): boolean {
        return this.dayErrors.size > 0;
    }

    loadClinicHoursAndSchedules(): void {
        if (!this.userId) return;

        this.loading = true;
        this.serverError = null;
        this.cdr.detectChanges();

        forkJoin({
            clinic: this.clinicWorkingHourService.GetAllWorkingHoursAndDays(),
            doctor: this.scheduleService.GetDoctorSchedules(this.userId)
        }).subscribe({
            next: ({ clinic, doctor }) => {
                const clinicData = clinic?.data;
                const clinicDays = clinicData?.days ?? [];
                this.appointmentDurationInMinutes = clinicData?.appointmentDurationInMinutes || 30;
                this.clinicConfigured = clinicDays.length > 0;

                const doctorList = Array.isArray(doctor?.data) ? doctor.data : [];
                this.buildScheduleState(clinicDays, doctorList);
                this.revalidate();

                this.loading = false;
                this.cdr.detectChanges();
            },
            error: (err) => {
                const msg = extractApiErrorMessage(err, 'حدث خطأ أثناء تحميل بيانات الجدول');
                this.serverError = msg;
                this.notificationService.error(msg);
                this.loading = false;
                this.cdr.detectChanges();
            }
        });
    }

    private buildScheduleState(clinicDays: ClinicWorkingDayDto[], doctorSchedules: DoctorSchedule[]): void {
        const clinicByDay = new Map<DayOfWeek, ClinicWorkingDayDto>(clinicDays.map((c) => [c.day, c]));
        const doctorByDay = new Map<DayOfWeek, DoctorSchedule>(doctorSchedules.map((d) => [d.dayOfWeek, d]));

        this.schedules = ORDERED_DAYS_OF_WEEK.map((day) => {
            const clinicDay = clinicByDay.get(day);
            const clinicScheduleType = clinicDay ? clinicDay.scheduleType : ScheduleType.Closed;
            const clinicPeriods: SchedulePeriodFormItem[] =
                clinicScheduleType === ScheduleType.Custom
                    ? (clinicDay?.periods ?? []).map((p) => {
                          const start = formatTimeForInput(p.openTime, '09:00');
                          const end = formatTimeForInput(p.closeTime, '17:00');
                          return {
                              id: p.id,
                              startTime: start,
                              endTime: end,
                              endDayOffset: p.endDayOffset ?? computeEndDayOffset(start, end)
                          };
                      })
                    : [];

            const docDay = doctorByDay.get(day);
            const isClinicClosed = clinicScheduleType === ScheduleType.Closed;
            const isAvailable = isClinicClosed ? false : Boolean(docDay?.isAvailable);
            const is24Hours = isAvailable && clinicScheduleType === ScheduleType.Open24Hours && Boolean(docDay?.is24Hours);

            const periods: SchedulePeriodFormItem[] =
                isAvailable && !is24Hours
                    ? (docDay?.periods ?? []).map((p) => {
                          const start = formatTimeForInput(p.startTime, '09:00');
                          const end = formatTimeForInput(p.endTime, '17:00');
                          return {
                              id: p.id,
                              startTime: start,
                              endTime: end,
                              endDayOffset: p.endDayOffset ?? computeEndDayOffset(start, end)
                          };
                      })
                    : [];

            return {
                id: docDay?.id,
                dayOfWeek: day,
                dayName: ARABIC_DAY_LABELS[day],
                isAvailable,
                is24Hours,
                periods,
                clinicScheduleType,
                clinicPeriods
            };
        });
    }

    onAvailabilityToggle(day: DoctorDayScheduleUI, isAvailable: boolean): void {
        if (day.clinicScheduleType === ScheduleType.Closed) {
            day.isAvailable = false;
            return;
        }

        day.isAvailable = isAvailable;
        if (!isAvailable) {
            day.is24Hours = false;
        } else if (day.clinicScheduleType === ScheduleType.Open24Hours && day.periods.length === 0 && !day.is24Hours) {
            day.periods = [{ startTime: '09:00', endTime: '17:00', endDayOffset: 0 }];
        } else if (!day.is24Hours && day.periods.length === 0) {
            day.periods =
                day.clinicPeriods.length > 0
                    ? day.clinicPeriods.map((p) => ({
                          startTime: p.startTime,
                          endTime: p.endTime,
                          endDayOffset: p.endDayOffset
                      }))
                    : [{ startTime: '09:00', endTime: '17:00', endDayOffset: 0 }];
        }
        this.revalidate();
    }

    on24HoursToggle(day: DoctorDayScheduleUI, checked: boolean): void {
        if (day.clinicScheduleType !== ScheduleType.Open24Hours) {
            day.is24Hours = false;
            return;
        }
        day.is24Hours = checked;
        if (checked) {
            day.isAvailable = true;
        } else if (day.isAvailable && day.periods.length === 0) {
            day.periods = [{ startTime: '09:00', endTime: '17:00', endDayOffset: 0 }];
        }
        this.revalidate();
    }

    copyFromClinicHours(): void {
        if (!this.clinicConfigured) {
            this.notificationService.warn('لم يتم إعداد ساعات عمل العيادة بعد.');
            return;
        }

        this.schedules.forEach((day) => {
            if (day.clinicScheduleType === ScheduleType.Closed) {
                day.isAvailable = false;
                day.is24Hours = false;
                day.periods = [];
            } else if (day.clinicScheduleType === ScheduleType.Open24Hours) {
                day.isAvailable = true;
                day.is24Hours = true;
                day.periods = [];
            } else {
                day.isAvailable = true;
                day.is24Hours = false;
                day.periods = day.clinicPeriods.map((p) => ({
                    startTime: p.startTime,
                    endTime: p.endTime,
                    endDayOffset: p.endDayOffset
                }));
            }
        });

        this.revalidate();
        this.notificationService.success('تم نسخ ساعات عمل العيادة بالكامل إلى جدول الطبيب.');
    }

    addPeriod(day: DoctorDayScheduleUI): void {
        if (day.clinicScheduleType === ScheduleType.Closed) return;

        day.isAvailable = true;
        day.is24Hours = false;

        let nextStart = day.clinicPeriods[0]?.startTime ?? '09:00';
        let nextEnd = day.clinicPeriods[0]?.endTime ?? '17:00';

        if (day.periods.length > 0) {
            const matchingClinicNext = day.clinicPeriods[day.periods.length];
            if (matchingClinicNext) {
                nextStart = matchingClinicNext.startTime;
                nextEnd = matchingClinicNext.endTime;
            } else {
                const last = day.periods[day.periods.length - 1];
                if (last.endDayOffset === 0 && last.endTime < '22:00') {
                    const [h, m] = last.endTime.split(':').map(Number);
                    const startH = Math.min(23, h + 1);
                    const endH = Math.min(23, startH + 3);
                    nextStart = `${startH.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
                    nextEnd = endH > startH ? `${endH.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}` : '00:00';
                }
            }
        }

        day.periods.push({
            startTime: nextStart,
            endTime: nextEnd,
            endDayOffset: computeEndDayOffset(nextStart, nextEnd)
        });
        this.revalidate();
    }

    removePeriod(day: DoctorDayScheduleUI, index: number): void {
        day.periods.splice(index, 1);
        if (day.periods.length === 0) {
            day.isAvailable = false;
            day.is24Hours = false;
        }
        this.revalidate();
    }

    onPeriodTimeChange(period: SchedulePeriodFormItem): void {
        period.endDayOffset = computeEndDayOffset(period.startTime, period.endTime);
        this.revalidate();
    }

    revalidate(): void {
        this.serverError = null;

        const doctorInputs: DayScheduleInput[] = this.schedules.map((d) => ({
            day: d.dayOfWeek,
            scheduleType: !d.isAvailable ? ScheduleType.Closed : d.is24Hours ? ScheduleType.Open24Hours : ScheduleType.Custom,
            periods: d.isAvailable && !d.is24Hours ? d.periods : []
        }));

        const clinicInputs: DayScheduleInput[] = this.schedules.map((d) => ({
            day: d.dayOfWeek,
            scheduleType: d.clinicScheduleType,
            periods: d.clinicScheduleType === ScheduleType.Custom ? d.clinicPeriods : []
        }));

        this.dayErrors = validateWeeklySchedule(
            doctorInputs,
            this.appointmentDurationInMinutes,
            this.clinicConfigured ? clinicInputs : undefined
        );
    }

    getDayErrors(day: DayOfWeek): string[] {
        return this.dayErrors.get(day) ?? [];
    }

    format12h(time: string): string {
        return formatTimeTo12HourAr(time);
    }

    formatPeriodDuration(period: SchedulePeriodFormItem): string {
        const mins = getPeriodDurationMinutes(period.startTime, period.endTime, period.endDayOffset);
        return formatDurationAr(mins);
    }

    resetForm(): void {
        this.loadClinicHoursAndSchedules();
        this.notificationService.info('تم التراجع عن التعديلات واستعادة الجدول المحفوظ');
    }

    onSubmit(): void {
        if (!this.userId) return;

        this.revalidate();
        if (this.hasValidationErrors) {
            this.notificationService.error('يرجى تصحيح الأخطاء الموضحة في الجدول قبل الحفظ.');
            return;
        }

        const payload: DoctorSchedule[] = this.schedules.map((s) => ({
            id: s.id ?? 0,
            dayOfWeek: s.dayOfWeek,
            isAvailable: s.isAvailable,
            is24Hours: s.isAvailable && s.is24Hours,
            periods:
                s.isAvailable && !s.is24Hours
                    ? s.periods.map((p) => ({
                          id: p.id ?? 0,
                          startTime: formatTimeForApi(p.startTime),
                          endTime: formatTimeForApi(p.endTime),
                          endDayOffset: p.endDayOffset
                      }))
                    : []
        }));

        this.saving = true;
        this.serverError = null;

        this.scheduleService.UpdateDoctorSchedules(this.userId, payload).subscribe({
            next: () => {
                this.saving = false;
                this.notificationService.success('تم تحديث جدول مواعيد الطبيب بنجاح');
                this.loadClinicHoursAndSchedules();
            },
            error: (err) => {
                this.saving = false;
                const msg = extractApiErrorMessage(err, 'حدث خطأ أثناء حفظ جدول الطبيب');
                this.serverError = msg;
                this.notificationService.error(msg);
                this.cdr.detectChanges();
            }
        });
    }
}
