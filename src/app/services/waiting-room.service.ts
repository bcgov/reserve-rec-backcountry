import { Injectable, signal } from '@angular/core';
import { DateTime } from 'luxon';
import { lastValueFrom } from 'rxjs';
import { ApiService } from './api.service';

// Backcountry's own key, so a day-use admission in the same tab never counts here.
export const ADMISSION_STORAGE_KEY = 'wr_admission_backcountry';

// Backcountry's own Mode 2 queue; day use's is MODE2#global#1, so neither admission counts for the other.
export const MODE2_FACILITY_KEY = 'MODE2#backcountry#1';

export interface AdmissionContext {
  facilityKey: string;
  dateKey: string;
  tokenExpiry: number;
  admittedAt: number;
}

@Injectable({ providedIn: 'root' })
export class WaitingRoomService {
  /** True when backcountry's Mode 2 (site-wide) queue is on. */
  public mode2Active = signal<boolean>(false);

  constructor(private apiService: ApiService) {}

  /** Called once at app startup to hydrate the mode2Active signal. */
  async loadMode2Status(): Promise<void> {
    try {
      const res: any = await lastValueFrom(
        this.apiService.get('waiting-room/mode2/status', { offering: 'backcountry' })
      );
      this.mode2Active.set(res?.data?.active === true);
    } catch {
      // Fail open: the API still holds bookings that lack an admission.
      this.mode2Active.set(false);
    }
  }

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
    if (admission.facilityKey === MODE2_FACILITY_KEY) {
      return admission.tokenExpiry > now;
    }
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

  /** The waiting room URL for backcountry's Mode 2 queue. The API ignores the date; it is the local one. */
  buildMode2WaitingRoomUrl(returnUrl: string): string {
    return this.buildWaitingRoomUrl('MODE2', 'backcountry', '1', DateTime.now().toISODate(), returnUrl);
  }

  buildWaitingRoomUrl(collectionId: string, activityType: string, activityId: string, startDate: string, returnUrl: string, facilityName?: string): string {
    const p: Record<string, string> = { collectionId, activityType, activityId, startDate, returnUrl };
    if (facilityName) p['facilityName'] = facilityName;
    // Resolve against <base href> so this works at / and path-mounted (/dayuse/).
    return new URL(`waitingroom.html?${new URLSearchParams(p).toString()}`, document.baseURI).toString();
  }
}
