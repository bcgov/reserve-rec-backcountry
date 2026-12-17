import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, Router, RouterStateSnapshot } from '@angular/router';
import { Constants } from '../constants';
import { AuthService } from '../services/auth.service';
import { CartService } from '../services/cart.service';
import { LoadingService } from '../services/loading.service';
import { MODE2_FACILITY_KEY, WaitingRoomService } from '../services/waiting-room.service';

@Injectable({ providedIn: 'root' })
export class WaitingRoomGuard implements CanActivate {
  constructor(
    private authService: AuthService,
    private cartService: CartService,
    private loadingService: LoadingService,
    private router: Router,
    private waitingRoomService: WaitingRoomService
  ) {}

  canActivate(_route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean {
    // --- Mode 2 (backcountry's site-wide gate) ---
    if (this.waitingRoomService.mode2Active()) {
      if (this.waitingRoomService.hasValidAdmission(MODE2_FACILITY_KEY, '')) {
        return true;
      }
      if (sessionStorage.getItem('wr_bypass_guard') === '1') {
        sessionStorage.removeItem('wr_bypass_guard');
        return true;
      }
      if (!this.isAuthenticatedOrRedirected(state)) {
        return false;
      }
      this.goToWaitingRoom(this.waitingRoomService.buildMode2WaitingRoomUrl(state.url));
      return false;
    }

    // --- Mode 1 (per-facility gate) ---
    const items = this.cartService.items();
    const waitingRoomItem = items.find(item => item.waitingRoomActive);

    if (!waitingRoomItem) {
      return true;
    }

    const facilityKey = `${waitingRoomItem.collectionId}#${waitingRoomItem.activityType}#${waitingRoomItem.activityId}`;
    const dateKey = waitingRoomItem.startDate;

    if (this.waitingRoomService.hasValidAdmission(facilityKey, dateKey)) {
      return true;
    }

    if (sessionStorage.getItem('wr_bypass_guard') === '1') {
      sessionStorage.removeItem('wr_bypass_guard');
      return true;
    }

    if (!this.isAuthenticatedOrRedirected(state)) {
      return false;
    }

    this.goToWaitingRoom(this.waitingRoomService.buildWaitingRoomUrl(
      waitingRoomItem.collectionId,
      waitingRoomItem.activityType,
      waitingRoomItem.activityId,
      waitingRoomItem.startDate,
      '/checkout'
    ));
    return false;
  }

  // The full page load takes a moment; keep the overlay up so the page being left (often the
  // signed-in login page) doesn't show through. A page restored from the back-forward cache clears it.
  private goToWaitingRoom(url: string): void {
    this.loadingService.addToFetchList(Constants.dataIds.WAITING_ROOM_REDIRECT);
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) this.loadingService.removeFromFetchList(Constants.dataIds.WAITING_ROOM_REDIRECT);
    }, { once: true });
    this.redirectTo(url);
  }

  private redirectTo(url: string): void {
    window.location.href = url;
  }

  /**
   * Ensures a user is signed in. Returns true when authenticated. When not,
   * stashes the return URL, routes to login with a waiting-room reason, and
   * returns false so the caller can abort.
   */
  private isAuthenticatedOrRedirected(state: RouterStateSnapshot): boolean {
    if (this.authService.getCurrentUser()) {
      return true;
    }
    sessionStorage.setItem('returnUrl', state.url);
    this.router.navigate(['/login'], { queryParams: { reason: 'waiting-room' }, state: { keepReturnUrl: true } });
    return false;
  }
}
