import { TestBed } from '@angular/core/testing';
import { Router, RouterStateSnapshot, ActivatedRouteSnapshot } from '@angular/router';

import { WaitingRoomGuard } from './waiting-room.guard';
import { AuthService } from '../services/auth.service';
import { ApiService } from '../services/api.service';
import { CartService } from '../services/cart.service';
import { LoadingService } from '../services/loading.service';
import { ADMISSION_STORAGE_KEY, MODE2_FACILITY_KEY, WaitingRoomService } from '../services/waiting-room.service';

describe('WaitingRoomGuard', () => {
  let guard: WaitingRoomGuard;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let routerSpy: jasmine.SpyObj<Router>;
  let cartServiceSpy: { items: jasmine.Spy };
  let loadingServiceSpy: jasmine.SpyObj<LoadingService>;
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
    loadingServiceSpy = jasmine.createSpyObj('LoadingService', ['addToFetchList', 'removeFromFetchList']);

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
        { provide: LoadingService, useValue: loadingServiceSpy },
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
    expect(loadingServiceSpy.addToFetchList).not.toHaveBeenCalled();
  });

  it('keeps the loading overlay up through the waiting-room redirect', () => {
    guard.canActivate(route, state);

    expect(loadingServiceSpy.addToFetchList).toHaveBeenCalledWith('waitingRoomRedirect');
    expect(loadingServiceSpy.removeFromFetchList).not.toHaveBeenCalled();
  });

  it('clears the overlay when the page comes back from the back-forward cache', () => {
    guard.canActivate(route, state);
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));

    expect(loadingServiceSpy.removeFromFetchList).toHaveBeenCalledWith('waitingRoomRedirect');
  });

  describe('with backcountry Mode 2 on', () => {
    const page = { url: '/facility/bcparks_1/backcountryCamp/7' } as RouterStateSnapshot;

    beforeEach(() => {
      TestBed.inject(WaitingRoomService).mode2Active.set(true);
      cartServiceSpy.items.and.returnValue([]);
    });

    it('passes with a backcountry Mode 2 admission', () => {
      storeAdmission(ADMISSION_STORAGE_KEY, MODE2_FACILITY_KEY, '');

      expect(guard.canActivate(route, page)).toBeTrue();
      expect(redirectSpy).not.toHaveBeenCalled();
    });

    it('sends a day-use Mode 2 admission to backcountry\'s own queue', () => {
      storeAdmission('wr_admission', 'MODE2#global#1', '');
      storeAdmission(ADMISSION_STORAGE_KEY, 'MODE2#global#1', '');

      expect(guard.canActivate(route, page)).toBeFalse();

      const url = new URL(redirectSpy.calls.mostRecent().args[0]);
      expect(url.searchParams.get('collectionId')).toBe('MODE2');
      expect(url.searchParams.get('activityType')).toBe('backcountry');
      expect(url.searchParams.get('activityId')).toBe('1');
      expect(url.searchParams.get('returnUrl')).toBe(page.url);
      expect(loadingServiceSpy.addToFetchList).toHaveBeenCalledWith('waitingRoomRedirect');
    });

    it('sends a signed-out user to login first', () => {
      authServiceSpy.getCurrentUser.and.returnValue(null);

      expect(guard.canActivate(route, page)).toBeFalse();
      expect(sessionStorage.getItem('returnUrl')).toBe(page.url);
      expect(redirectSpy).not.toHaveBeenCalled();
    });
  });
});
