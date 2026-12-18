import { Injectable, signal } from '@angular/core';
import { DateTime } from 'luxon';
import { lastValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { ServerTimeService } from './server-time.service';

// Backcountry's own key, so a day-use admission in the same tab never counts here.
export const ADMISSION_STORAGE_KEY = 'wr_admission_backcountry';

// Backcountry's own Mode 2 queue; day use's is MODE2#global#1, so neither admission counts for the other.
export const MODE2_FACILITY_KEY = 'MODE2#backcountry#1';

// Claim times (device ms) written by waitingroom.js after each successful claim.
export const CLAIMS_STORAGE_KEY = 'wr_claims_backcountry';
const LOOP_CLAIMS = 3;
const LOOP_WINDOW_MS = 60 * 1000;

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

  constructor(private apiService: ApiService, private serverTime: ServerTimeService) {}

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
    const matches = admission.facilityKey === MODE2_FACILITY_KEY ||
      (admission.facilityKey === facilityKey && admission.dateKey === dateKey);
    if (!matches) return false;
    // Repeated claims mean this check is looping; the booking API still verifies the admission cookie.
    return !this.isExpired(admission) || this.recentClaimCount() >= LOOP_CLAIMS;
  }

  /** Seconds until expiry. tokenExpiry is in server seconds, so count on server time, not the device clock. */
  secondsLeft(admission: Pick<AdmissionContext, 'tokenExpiry'>): number {
    return admission.tokenExpiry - Math.floor(this.serverTime.now().toMillis() / 1000);
  }

  isExpired(admission: Pick<AdmissionContext, 'tokenExpiry'>): boolean {
    return this.secondsLeft(admission) <= 0;
  }

  private recentClaimCount(): number {
    try {
      const claims: unknown = JSON.parse(sessionStorage.getItem(CLAIMS_STORAGE_KEY) || '[]');
      const now = Date.now();
      return Array.isArray(claims)
        ? claims.filter(t => typeof t === 'number' && now - t < LOOP_WINDOW_MS).length
        : 0;
    } catch {
      return 0;
    }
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
