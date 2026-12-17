import { ChangeDetectorRef, Component, inject, OnInit, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { extractApiErrorMessage } from '@/app/core/models/api-response';
import { NotificationService } from '@/app/core/services/notification.service';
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
import { ClinicWorkingDayDto, GetAllWorkingHoursAndDays } from '../../models/requests/get-all-working-hours-and-days';
import { ClinicWorkingHoursAndDaysService } from '../../services/clinic-working-hours-and-days.service';

interface ClinicDayUI {
    id?: number;
    day: DayOfWeek;
    dayName: string;
    isOpen: boolean;
    is24Hours: boolean;
    periods: SchedulePeriodFormItem[];
}

@Component({
    selector: 'app-clinic-working-hour-form',
    standalone: true,
    imports: [CommonModule, FormsModule, SelectModule, ToggleSwitch],
    templateUrl: './clinic-working-hour-form.html',
    styleUrl: './clinic-working-hour-form.scss'
})
export class ClinicWorkingHourForm implements OnInit {
    stepCompleted = output<void>();

    private readonly cdr = inject(ChangeDetectorRef);
    private readonly workingHoursService = inject(ClinicWorkingHoursAndDaysService);
    private readonly notificationService = inject(NotificationService);

    loading = true;
    saving = false;
    isEditMode = false;
    serverError: string | null = null;
    appointmentDurationInMinutes = 30;

    days: ClinicDayUI[] = [];
    dayErrors = new Map<DayOfWeek, string[]>();

    durations = [
        { label: '15 دقيقة', value: 15 },
        { label: '20 دقيقة', value: 20 },
        { label: '30 دقيقة', value: 30 },
        { label: '45 دقيقة', value: 45 },
        { label: '60 دقيقة (ساعة)', value: 60 },
        { label: '90 دقيقة', value: 90 },
        { label: '120 دقيقة (ساعتان)', value: 120 }
    ];

    ngOnInit(): void {
        this.loadData();
    }

    get isAll24Hours(): boolean {
        return this.days.length === 7 && this.days.every((d) => d.isOpen && d.is24Hours);
    }

    get openDaysCount(): number {
        return this.days.filter((d) => d.isOpen).length;
    }

    get holidayDaysCount(): number {
        return this.days.filter((d) => !d.isOpen).length;
    }

    get totalPeriodsCount(): number {
        return this.days.reduce((sum, d) => {
            if (!d.isOpen) return sum;
            return sum + (d.is24Hours ? 1 : d.periods.length);
        }, 0);
    }

    get hasValidationErrors(): boolean {
        return this.dayErrors.size > 0;
    }

    loadData(): void {
        this.loading = true;
        this.serverError = null;
        this.cdr.detectChanges();

        this.workingHoursService.GetAllWorkingHoursAndDays().subscribe({
            next: (res) => {
                const data = res?.data;
                if (data && Array.isArray(data.days) && data.days.length > 0) {
                    this.isEditMode = true;
                    this.appointmentDurationInMinutes = data.appointmentDurationInMinutes || 30;
                    this.populateFromResponse(data);
                } else {
                    this.isEditMode = false;
                    this.appointmentDurationInMinutes = data?.appointmentDurationInMinutes || 30;
                    this.initDefaults();
                }

                this.revalidate();
                this.loading = false;
                this.cdr.detectChanges();
            },
            error: (err) => {
                if (err?.status === 404) {
                    this.isEditMode = false;
                    this.initDefaults();
                    this.revalidate();
                } else {
                    const msg = extractApiErrorMessage(err, 'حدث خطأ أثناء تحميل أوقات عمل العيادة');
                    this.serverError = msg;
                    this.notificationService.error(msg);
                    if (this.days.length === 0) {
                        this.initDefaults();
                    }
                }
                this.loading = false;
                this.cdr.detectChanges();
            }
        });
    }

    private initDefaults(): void {
        this.days = ORDERED_DAYS_OF_WEEK.map((day) => {
            const isWeekendHoliday = day === DayOfWeek.Friday || day === DayOfWeek.Saturday;
            return {
                day,
                dayName: ARABIC_DAY_LABELS[day],
                isOpen: !isWeekendHoliday,
                is24Hours: false,
                periods: isWeekendHoliday ? [] : [{ startTime: '09:00', endTime: '17:00', endDayOffset: 0 }]
            };
        });
    }

    private populateFromResponse(data: GetAllWorkingHoursAndDays): void {
        const byDay = new Map<DayOfWeek, ClinicWorkingDayDto>(data.days.map((d) => [d.day, d]));

        this.days = ORDERED_DAYS_OF_WEEK.map((day) => {
            const existing = byDay.get(day);
            if (!existing) {
                return {
                    day,
                    dayName: ARABIC_DAY_LABELS[day],
                    isOpen: false,
                    is24Hours: false,
                    periods: []
                };
            }

            const isOpen = existing.scheduleType !== ScheduleType.Closed;
            const is24Hours = existing.scheduleType === ScheduleType.Open24Hours;

            return {
                id: existing.id,
                day,
                dayName: ARABIC_DAY_LABELS[day],
                isOpen,
                is24Hours,
                periods:
                    isOpen && !is24Hours
                        ? (existing.periods ?? []).map((p) => {
                              const start = formatTimeForInput(p.openTime, '09:00');
                              const end = formatTimeForInput(p.closeTime, '17:00');
                              return {
                                  id: p.id,
                                  startTime: start,
                                  endTime: end,
                                  endDayOffset: p.endDayOffset ?? computeEndDayOffset(start, end)
                              };
                          })
                        : []
            };
        });
    }

    onDayOpenToggle(day: ClinicDayUI, isOpen: boolean): void {
        day.isOpen = isOpen;
        if (!isOpen) {
            day.is24Hours = false;
        } else if (!day.is24Hours && day.periods.length === 0) {
            day.periods.push({ startTime: '09:00', endTime: '17:00', endDayOffset: 0 });
        }
        this.revalidate();
    }

    onDay24HoursToggle(day: ClinicDayUI, checked: boolean): void {
        day.is24Hours = checked;
        if (checked) {
            day.isOpen = true;
        } else if (day.isOpen && day.periods.length === 0) {
            day.periods.push({ startTime: '09:00', endTime: '17:00', endDayOffset: 0 });
        }
        this.revalidate();
    }

    onAll24HoursToggle(checked: boolean): void {
        this.days.forEach((day) => {
            day.isOpen = true;
            day.is24Hours = checked;
            if (!checked && day.periods.length === 0) {
                day.periods = [{ startTime: '09:00', endTime: '17:00', endDayOffset: 0 }];
            }
        });
        this.revalidate();
    }

    applyFirstOpenDayToAllOpenDays(): void {
        const template = this.days.find((d) => d.isOpen && !d.is24Hours && d.periods.length > 0);
        if (!template) {
            this.notificationService.info('اختر يوماً مفتوحاً بفترات مخصصة أولاً لتطبيقه على باقي الأيام المفتوحة.');
            return;
        }

        let updatedCount = 0;
        this.days.forEach((day) => {
            if (day.day !== template.day && day.isOpen) {
                day.is24Hours = false;
                day.periods = template.periods.map((p) => ({
                    startTime: p.startTime,
                    endTime: p.endTime,
                    endDayOffset: p.endDayOffset
                }));
                updatedCount++;
            }
        });

        this.revalidate();
        if (updatedCount > 0) {
            this.notificationService.success(`تم نسخ فترات يوم ${template.dayName} إلى ${updatedCount} أيام مفتوحة.`);
        } else {
            this.notificationService.info('لا توجد أيام مفتوحة أخرى لتطبيق النسخ عليها.');
        }
    }

    addPeriod(day: ClinicDayUI): void {
        day.isOpen = true;
        day.is24Hours = false;

        let nextStart = '09:00';
        let nextEnd = '17:00';

        if (day.periods.length > 0) {
            const last = day.periods[day.periods.length - 1];
            if (last.endDayOffset === 0 && last.endTime < '22:00') {
                const [h, m] = last.endTime.split(':').map(Number);
                const startH = Math.min(23, h + 1);
                const endH = Math.min(23, startH + 4);
                nextStart = `${startH.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
                nextEnd = endH > startH ? `${endH.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}` : '00:00';
            }
        }

        day.periods.push({
            startTime: nextStart,
            endTime: nextEnd,
            endDayOffset: computeEndDayOffset(nextStart, nextEnd)
        });
        this.revalidate();
    }

    removePeriod(day: ClinicDayUI, index: number): void {
        day.periods.splice(index, 1);
        if (day.periods.length === 0) {
            day.isOpen = false;
            day.is24Hours = false;
        }
        this.revalidate();
    }

    onPeriodTimeChange(period: SchedulePeriodFormItem): void {
        period.endDayOffset = computeEndDayOffset(period.startTime, period.endTime);
        this.revalidate();
    }

    onDurationChange(): void {
        this.revalidate();
    }

    revalidate(): void {
        this.serverError = null;
        this.dayErrors = validateWeeklySchedule(this.toScheduleInputs(), this.appointmentDurationInMinutes);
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

    private toScheduleInputs(): DayScheduleInput[] {
        return this.days.map((d) => ({
            day: d.day,
            scheduleType: !d.isOpen ? ScheduleType.Closed : d.is24Hours ? ScheduleType.Open24Hours : ScheduleType.Custom,
            periods: d.isOpen && !d.is24Hours ? d.periods : []
        }));
    }

    resetForm(): void {
        this.loadData();
        this.notificationService.info('تمت استعادة البيانات المحفوظة');
    }

    onSubmit(): void {
        this.revalidate();

        if (this.openDaysCount === 0) {
            const msg = 'برجاء تفعيل يوم عمل واحد على الأقل للعيادة.';
            this.serverError = msg;
            this.notificationService.warn(msg);
            return;
        }

        if (this.hasValidationErrors) {
            this.notificationService.error('يرجى تصحيح الأخطاء الموضحة في الجدول قبل الحفظ.');
            return;
        }

        const payload = {
            appointmentDurationInMinutes: this.appointmentDurationInMinutes,
            days: this.days.map((d) => {
                const scheduleType = !d.isOpen
                    ? ScheduleType.Closed
                    : d.is24Hours
                      ? ScheduleType.Open24Hours
                      : ScheduleType.Custom;

                return {
                    day: d.day,
                    scheduleType,
                    periods:
                        scheduleType === ScheduleType.Custom
                            ? d.periods.map((p) => ({
                                  openTime: formatTimeForApi(p.startTime),
                                  closeTime: formatTimeForApi(p.endTime),
                                  endDayOffset: p.endDayOffset
                              }))
                            : []
                };
            })
        };

        this.saving = true;
        this.serverError = null;

        if (this.isEditMode) {
            this.workingHoursService.UpdateClinicWorkingHoursAndDays(payload).subscribe({
                next: () => {
                    this.saving = false;
                    this.notificationService.success('تم تحديث ساعات عمل العيادة بنجاح');
                    this.loadData();
                },
                error: (err) => {
                    this.saving = false;
                    const msg = extractApiErrorMessage(err, 'حدث خطأ أثناء حفظ التعديلات');
                    this.serverError = msg;
                    this.notificationService.error(msg);
                    this.cdr.detectChanges();
                }
            });
        } else {
            this.workingHoursService.CreateClinicWorkingHour(payload).subscribe({
                next: () => {
                    this.saving = false;
                    this.notificationService.success('تم إعداد ساعات عمل العيادة بنجاح');
                    this.isEditMode = true;
                    this.stepCompleted.emit();
                    this.loadData();
                },
                error: (err) => {
                    this.saving = false;
                    const msg = extractApiErrorMessage(err, 'حدث خطأ أثناء إعداد ساعات العمل');
                    this.serverError = msg;
                    this.notificationService.error(msg);
                    this.cdr.detectChanges();
                }
            });
        }
    }
}
