import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, Router, RouterStateSnapshot } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { CartService } from '../services/cart.service';
import { WaitingRoomService } from '../services/waiting-room.service';

@Injectable({ providedIn: 'root' })
export class WaitingRoomGuard implements CanActivate {
  constructor(
    private authService: AuthService,
    private cartService: CartService,
    private router: Router,
    private waitingRoomService: WaitingRoomService
  ) {}

  canActivate(_route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean {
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

    this.redirectTo(this.waitingRoomService.buildWaitingRoomUrl(
      waitingRoomItem.collectionId,
      waitingRoomItem.activityType,
      waitingRoomItem.activityId,
      waitingRoomItem.startDate,
      '/checkout'
    ));
    return false;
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
