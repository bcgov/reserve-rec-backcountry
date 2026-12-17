import { TestBed } from '@angular/core/testing';
import { Router, RouterStateSnapshot, ActivatedRouteSnapshot } from '@angular/router';

import { WaitingRoomGuard } from './waiting-room.guard';
import { AuthService } from '../services/auth.service';
import { ApiService } from '../services/api.service';
import { CartService } from '../services/cart.service';
import { ADMISSION_STORAGE_KEY } from '../services/waiting-room.service';

describe('WaitingRoomGuard', () => {
  let guard: WaitingRoomGuard;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let routerSpy: jasmine.SpyObj<Router>;
  let cartServiceSpy: { items: jasmine.Spy };
  let redirectSpy: jasmine.Spy;

  const route = {} as ActivatedRouteSnapshot;
  const state = { url: '/checkout' } as RouterStateSnapshot;
  const queuedItem = {
    collectionId: 'bcparks_1',
    activityType: 'backcountryCamp',
    activityId: '7',
    startDate: '2027-07-01',
    waitingRoomActive: true,
  };
  const queuedFacilityKey = 'bcparks_1#backcountryCamp#7';

  function storeAdmission(key: string, facilityKey: string, dateKey: string): void {
    const tokenExpiry = Math.floor(Date.now() / 1000) + 600;
    sessionStorage.setItem(key, JSON.stringify({ facilityKey, dateKey, tokenExpiry, admittedAt: 0 }));
  }

  beforeEach(() => {
    authServiceSpy = jasmine.createSpyObj('AuthService', ['getCurrentUser']);
    authServiceSpy.getCurrentUser.and.returnValue({ username: 'test-user' });
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);
    cartServiceSpy = { items: jasmine.createSpy('items').and.returnValue([queuedItem]) };

    for (const key of [ADMISSION_STORAGE_KEY, 'wr_admission', 'wr_bypass_guard', 'returnUrl']) {
      sessionStorage.removeItem(key);
    }

    TestBed.configureTestingModule({
      providers: [
        WaitingRoomGuard,
        { provide: AuthService, useValue: authServiceSpy },
        { provide: ApiService, useValue: {} },
        { provide: Router, useValue: routerSpy },
        { provide: CartService, useValue: cartServiceSpy },
      ],
    });

    guard = TestBed.inject(WaitingRoomGuard);

    // window.location.href can't be spied on in real Chrome, and assigning it
    // would navigate the runner away, so the guard routes redirects through redirectTo().
    redirectSpy = spyOn<any>(guard, 'redirectTo').and.stub();
  });

  afterEach(() => {
    sessionStorage.removeItem(ADMISSION_STORAGE_KEY);
    sessionStorage.removeItem('wr_admission');
  });

  it('passes when no cart item needs a queue', () => {
    cartServiceSpy.items.and.returnValue([{ ...queuedItem, waitingRoomActive: false }]);

    expect(guard.canActivate(route, state)).toBeTrue();
    expect(redirectSpy).not.toHaveBeenCalled();
  });

  it('passes a queued item with a backcountry admission for its facility and date', () => {
    storeAdmission(ADMISSION_STORAGE_KEY, queuedFacilityKey, queuedItem.startDate);

    expect(guard.canActivate(route, state)).toBeTrue();
    expect(redirectSpy).not.toHaveBeenCalled();
  });

  it('sends a queued item without admission to that facility\'s waiting room', () => {
    expect(guard.canActivate(route, state)).toBeFalse();

    const url = new URL(redirectSpy.calls.mostRecent().args[0]);
    expect(url.searchParams.get('collectionId')).toBe('bcparks_1');
    expect(url.searchParams.get('startDate')).toBe('2027-07-01');
  });

  it('ignores an admission stored under the day-use key', () => {
    storeAdmission('wr_admission', queuedFacilityKey, queuedItem.startDate);

    expect(guard.canActivate(route, state)).toBeFalse();
    expect(redirectSpy).toHaveBeenCalled();
  });

  it('ignores a day-use site-wide (Mode 2) admission', () => {
    storeAdmission(ADMISSION_STORAGE_KEY, 'MODE2#global#1', '');

    expect(guard.canActivate(route, state)).toBeFalse();
    expect(redirectSpy).toHaveBeenCalled();
  });

  it('unauthenticated: stashes returnUrl and navigates to /login instead of the waiting room', () => {
    authServiceSpy.getCurrentUser.and.returnValue(null);

    expect(guard.canActivate(route, state)).toBeFalse();
    expect(sessionStorage.getItem('returnUrl')).toBe('/checkout');
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { reason: 'waiting-room' }, state: { keepReturnUrl: true } });
    expect(redirectSpy).not.toHaveBeenCalled();
  });
});
