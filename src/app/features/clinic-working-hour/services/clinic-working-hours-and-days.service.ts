import { ApiResponse } from '@/app/core/models/api-response';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { CreateClinicWorkingHour } from '../models/responses/create-clinic-working-hour';
import { environment } from '@/environments/environment';
import { UpdateClinicWorkingHoursAndDays } from '../models/responses/update-clinic-working-hours-and-days';
import { GetAllWorkingHoursAndDays } from '../models/requests/get-all-working-hours-and-days';

@Injectable({
    providedIn: 'root'
})
export class ClinicWorkingHoursAndDaysService {
    private readonly http = inject(HttpClient);

    CreateClinicWorkingHour(request: CreateClinicWorkingHour): Observable<ApiResponse<boolean>> {
        return this.http.post<ApiResponse<boolean>>(`${environment.apiUrl}/ClinicWorkingHours`, request);
    }

    GetAllWorkingHoursAndDays(): Observable<ApiResponse<GetAllWorkingHoursAndDays>> {
        return this.http.get<ApiResponse<GetAllWorkingHoursAndDays>>(`${environment.apiUrl}/ClinicWorkingHours`);
    }

    UpdateClinicWorkingHoursAndDays(request: UpdateClinicWorkingHoursAndDays): Observable<ApiResponse<boolean>> {
        return this.http.put<ApiResponse<boolean>>(`${environment.apiUrl}/ClinicWorkingHours`, request);
    }
}
