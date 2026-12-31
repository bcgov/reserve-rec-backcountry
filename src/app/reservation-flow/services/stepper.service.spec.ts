import { TestBed } from '@angular/core/testing';

import { StepId, StepperService } from './stepper.service';
import { FeatureFlagService } from '../../services/feature-flag.service';

describe('StepperService', () => {
  const createService = (paymentsEnabled: boolean): StepperService => {
    TestBed.configureTestingModule({
      providers: [{
        provide: FeatureFlagService,
        useValue: { isEnabled: () => paymentsEnabled }
      }]
    });
    return TestBed.inject(StepperService);
  };

  const goTo = (service: StepperService, stepId: StepId): void =>
    service.currentStepIndex.set(service.getSteps().findIndex(step => step.id === stepId));

  it('lists the checkout steps in order without Payment', () => {
    const service = createService(false);

    expect(service.getSteps().map(step => step.id))
      .toEqual(['confirm-details', 'agreements', 'visitors-details', 'equipment']);
  });

  it('lists the checkout steps in order with Payment last', () => {
    const service = createService(true);

    expect(service.getSteps().map(step => step.id))
      .toEqual(['confirm-details', 'agreements', 'visitors-details', 'equipment', 'payment']);
  });

  it('does not allow advancing from Equipment when Payment is disabled', () => {
    const service = createService(false);
    service.markStepValid('equipment', true);
    goTo(service, 'equipment');

    expect(service.currentStepId()).toBe('equipment');
    expect(service.canGoNext()).toBeFalse();
  });

  it('allows advancing from Equipment to Payment when Payment is enabled', () => {
    const service = createService(true);
    service.markStepValid('equipment', true);
    goTo(service, 'equipment');

    expect(service.canGoNext()).toBeTrue();

    goTo(service, 'payment');
    service.markStepValid('payment', true);
    expect(service.canGoNext()).toBeFalse();
  });

  it('counts payment attempts against the booking they were made for', () => {
    const service = createService(true);

    expect(service.recordPaymentAttempt('booking-1')).toBe(1);
    expect(service.recordPaymentAttempt('booking-1')).toBe(2);

    expect(service.getPaymentProgress('booking-1').attempts).toBe(2);
    expect(service.getPaymentProgress('booking-2').attempts).toBe(0);
  });

  it('holds a payment block without losing the attempts already spent', () => {
    const service = createService(true);
    service.recordPaymentAttempt('booking-1');

    service.blockPayment('booking-1', 'Do not pay again.');

    expect(service.getPaymentProgress('booking-1')).toEqual({
      attempts: 1,
      blockedMessage: 'Do not pay again.'
    });
    expect(service.getPaymentProgress('booking-2').blockedMessage).toBeNull();
  });
});
