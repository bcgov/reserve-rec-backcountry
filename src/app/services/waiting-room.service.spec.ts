import { TestBed } from '@angular/core/testing';

import { ADMISSION_STORAGE_KEY, CLAIMS_STORAGE_KEY, MODE2_FACILITY_KEY, WaitingRoomService } from './waiting-room.service';
import { ApiService } from './api.service';
import { ServerTimeService } from './server-time.service';

describe('WaitingRoomService.hasValidAdmission', () => {
  const deviceNow = Date.UTC(2026, 11, 17, 18, 0, 0);
  const FIFTEEN_MIN = 15 * 60 * 1000;
  const FACILITY = 'c1#backcountryCamp#a1';
  const DATE = '2026-12-17';
  let service: WaitingRoomService;
  let serverTime: ServerTimeService;

  const storeAdmission = (tokenExpiryMs: number, facilityKey = FACILITY) =>
    sessionStorage.setItem(ADMISSION_STORAGE_KEY, JSON.stringify({
      facilityKey, dateKey: DATE, tokenExpiry: Math.floor(tokenExpiryMs / 1000), admittedAt: 0,
    }));
  const storeClaims = (...agesMs: number[]) =>
    sessionStorage.setItem(CLAIMS_STORAGE_KEY, JSON.stringify(agesMs.map(age => deviceNow - age)));

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(deviceNow));
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: {} }] });
    service = TestBed.inject(WaitingRoomService);
    serverTime = TestBed.inject(ServerTimeService);
  });

  afterEach(() => {
    jasmine.clock().uninstall();
    sessionStorage.clear();
  });

  it('accepts an admission that is live on server time when the device clock runs 15 minutes fast', () => {
    serverTime.record({ serverTime: deviceNow - FIFTEEN_MIN });
    storeAdmission(deviceNow - FIFTEEN_MIN + 10 * 60 * 1000);

    expect(service.hasValidAdmission(FACILITY, DATE)).toBeTrue();
  });

  it('rejects an expired admission when the device clock is correct', () => {
    serverTime.record({ serverTime: deviceNow });
    storeAdmission(deviceNow - 60 * 1000);

    expect(service.hasValidAdmission(FACILITY, DATE)).toBeFalse();
  });

  it('applies the server-time check to the Mode 2 admission too', () => {
    serverTime.record({ serverTime: deviceNow - FIFTEEN_MIN });
    storeAdmission(deviceNow - FIFTEEN_MIN + 10 * 60 * 1000, MODE2_FACILITY_KEY);

    expect(service.hasValidAdmission(MODE2_FACILITY_KEY, '')).toBeTrue();
  });

  it('accepts an expired-looking admission after 3 claims in the last minute', () => {
    storeAdmission(deviceNow - 60 * 1000);
    storeClaims(40 * 1000, 20 * 1000, 0);

    expect(service.hasValidAdmission(FACILITY, DATE)).toBeTrue();
  });

  it('rejects an expired-looking admission after only 2 claims in the last minute', () => {
    storeAdmission(deviceNow - 60 * 1000);
    storeClaims(20 * 1000, 0);

    expect(service.hasValidAdmission(FACILITY, DATE)).toBeFalse();
  });

  it('ignores claims older than a minute', () => {
    storeAdmission(deviceNow - 60 * 1000);
    storeClaims(61 * 1000, 20 * 1000, 0);

    expect(service.hasValidAdmission(FACILITY, DATE)).toBeFalse();
  });

  it('does not let repeated claims admit a different facility', () => {
    storeAdmission(deviceNow - 60 * 1000);
    storeClaims(40 * 1000, 20 * 1000, 0);

    expect(service.hasValidAdmission('c2#backcountryCamp#a1', DATE)).toBeFalse();
  });
});
