import { TestBed } from '@angular/core/testing';

import { AdmissionCountdownComponent } from './admission-countdown.component';
import { ApiService } from '../../services/api.service';
import { ServerTimeService } from '../../services/server-time.service';
import { ADMISSION_STORAGE_KEY, WaitingRoomService } from '../../services/waiting-room.service';

describe('AdmissionCountdownComponent', () => {
  const deviceNow = Date.UTC(2026, 11, 17, 18, 0, 0);
  const serverNow = deviceNow - 15 * 60 * 1000;
  let waitingRoomService: WaitingRoomService;
  let component: AdmissionCountdownComponent;

  const storeAdmission = (tokenExpiryMs: number) => sessionStorage.setItem(ADMISSION_STORAGE_KEY, JSON.stringify({
    facilityKey: 'c1#backcountryCamp#a1', dateKey: '2026-12-17', tokenExpiry: Math.floor(tokenExpiryMs / 1000), admittedAt: 0,
  }));

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(deviceNow));
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: {} }] });
    TestBed.inject(ServerTimeService).record({ serverTime: serverNow });
    waitingRoomService = TestBed.inject(WaitingRoomService);
    component = new AdmissionCountdownComponent(waitingRoomService);
  });

  afterEach(() => {
    component.ngOnDestroy();
    jasmine.clock().uninstall();
    sessionStorage.clear();
  });

  it('keeps an admission that is live on server time when the device clock runs fast', () => {
    storeAdmission(serverNow + 10 * 60 * 1000);

    component.ngOnInit();
    jasmine.clock().tick(1000);

    expect(waitingRoomService.getAdmission()).not.toBeNull();
    expect(component.visible()).toBeTrue();
  });

  it('counts down on server time', () => {
    storeAdmission(serverNow + 10 * 60 * 1000);

    component.ngOnInit();

    expect(component.display()).toBe('10:00');
  });

  it('clears the admission once it expires on server time', () => {
    storeAdmission(serverNow + 5 * 1000);

    component.ngOnInit();
    jasmine.clock().tick(6000);

    expect(waitingRoomService.getAdmission()).toBeNull();
    expect(component.visible()).toBeFalse();
  });
});
