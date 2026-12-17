import { Injectable } from '@angular/core';
import { lastValueFrom } from 'rxjs';
import { ApiService } from './api.service';

// Backcountry's own key, so a day-use admission in the same tab never counts here.
export const ADMISSION_STORAGE_KEY = 'wr_admission_backcountry';

export interface AdmissionContext {
  facilityKey: string;
  dateKey: string;
  tokenExpiry: number;
  admittedAt: number;
}

@Injectable({ providedIn: 'root' })
export class WaitingRoomService {
  constructor(private apiService: ApiService) {}

  getAdmission(): AdmissionContext | null {
    try {
      const stored = sessionStorage.getItem(ADMISSION_STORAGE_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  }

  hasValidAdmission(facilityKey: string, dateKey: string): boolean {
    const admission = this.getAdmission();
    if (!admission) return false;
    const now = Math.floor(Date.now() / 1000);
    return (
      admission.facilityKey === facilityKey &&
      admission.dateKey === dateKey &&
      admission.tokenExpiry > now
    );
  }

  clearAdmission(): void {
    sessionStorage.removeItem(ADMISSION_STORAGE_KEY);
  }

  async sendHeartbeat(): Promise<void> {
    try {
      const res: any = await lastValueFrom(
        this.apiService.post('waiting-room/heartbeat', {}, {})
      );
      const newExpiry = res?.data?.tokenExpiry;
      if (newExpiry) {
        const admission = this.getAdmission();
        if (admission) {
          sessionStorage.setItem(ADMISSION_STORAGE_KEY, JSON.stringify({ ...admission, tokenExpiry: newExpiry }));
        }
      }
    } catch (err) {
      console.warn('Waiting room heartbeat failed:', err);
    }
  }

  buildWaitingRoomUrl(collectionId: string, activityType: string, activityId: string, startDate: string, returnUrl: string, facilityName?: string): string {
    const p: Record<string, string> = { collectionId, activityType, activityId, startDate, returnUrl };
    if (facilityName) p['facilityName'] = facilityName;
    // Resolve against <base href> so this works at / and path-mounted (/dayuse/).
    return new URL(`waitingroom.html?${new URLSearchParams(p).toString()}`, document.baseURI).toString();
  }
}
