import { TestBed } from '@angular/core/testing';
import { ChangeDetectorRef } from '@angular/core';
import { of, throwError } from 'rxjs';

import { PaymentStepComponent } from './payment-step.component';
import { StepperService } from '../../../services/stepper.service';
import { ApiService } from '../../../../services/api.service';
import { FeatureFlagService } from '../../../../services/feature-flag.service';

const ACCOUNT = {
  sub: 'user-1',
  given_name: 'Test',
  family_name: 'User',
  email: 'test@example.invalid',
  'custom:streetAddress': '1 Test Street',
  'custom:city': 'Victoria',
  'custom:province': 'British Columbia',
  'custom:postalCode': 'V8W 1A1',
  'custom:country': 'Canada',
  'custom:mobilePhone': '+12505550123',
};

describe('PaymentStepComponent', () => {
  let component: PaymentStepComponent;
  let apiService: jasmine.SpyObj<ApiService>;
  let stepperService: StepperService;
  let checkoutInstance: { createToken: jasmine.Spy };

  // A fresh payment step against the same stepper service, as the flow builds when the
  // visitor leaves this step and comes back.
  const newPaymentStep = (): PaymentStepComponent => {
    const step = TestBed.runInInjectionContext(() => new PaymentStepComponent(
      stepperService,
      apiService,
      {} as ChangeDetectorRef
    ));

    step.cartItem = { feeInformation: { total: 25.5 } } as any;
    step.bookingId = 'booking-1';
    step.sessionId = 'session-1';
    step.user = { ...ACCOUNT };
    (step as any).checkoutInstance = checkoutInstance;
    step.cardholderName = 'Test Cardholder';
    step.cardNumberComplete.set(true);
    step.cardExpiryComplete.set(true);
    step.cardCVVComplete.set(true);
    return step;
  };

  const declines = (): void => {
    checkoutInstance.createToken.and.callFake((callback: (result: any) => void) => {
      callback({ token: 'token-1' });
    });
  };

  beforeEach(() => {
    apiService = jasmine.createSpyObj<ApiService>('ApiService', ['post']);
    checkoutInstance = {
      createToken: jasmine.createSpy('createToken')
    };

    TestBed.configureTestingModule({
      providers: [{
        provide: FeatureFlagService,
        useValue: { isEnabled: () => true }
      }]
    });
    stepperService = TestBed.inject(StepperService);
    component = newPaymentStep();
  });

  it('does not tokenize or submit when card details are invalid', () => {
    component.cardCVVComplete.set(false);

    component.onSubmit();

    expect(checkoutInstance.createToken).not.toHaveBeenCalled();
    expect(apiService.post).not.toHaveBeenCalled();
    expect(component.paymentError()).toContain('complete all card fields');
  });

  it('submits the booking total and emits completion after payment succeeds', () => {
    apiService.post.and.returnValue(of({ data: { response: { success: true } } }) as any);
    checkoutInstance.createToken.and.callFake((callback: (result: any) => void) => {
      callback({ token: 'token-1' });
    });

    const completed: boolean[] = [];
    const processing: boolean[] = [];
    component.stepCompleted.subscribe(value => completed.push(value));
    component.processingChange.subscribe(value => processing.push(value));

    component.onSubmit();

    expect(apiService.post).toHaveBeenCalledWith('transactions', jasmine.objectContaining({
      bookingId: 'booking-1',
      sessionId: 'session-1',
      trnAmount: 25.5,
      token: 'token-1',
      userId: 'user-1',
      cardholderName: 'Test Cardholder'
    }));
    expect(completed).toEqual([true]);
    expect(processing).toEqual([true, false]);
    expect(component.isProcessing()).toBeFalse();
    expect(component.paymentSucceeded()).toBeTrue();

    component.onSubmit();

    expect(checkoutInstance.createToken).toHaveBeenCalledTimes(1);
    expect(apiService.post).toHaveBeenCalledTimes(1);
  });

  it('sends booking completion details from the form in the payment request', () => {
    component.form = {
      value: {
        addressInfo: {
          streetAddress: '12 Main Street',
          city: 'Victoria',
          postalCode: 'V8W 1A1',
          province: 'British Columbia',
          country: 'Canada'
        },
        equipmentInfo: {
          licensePlate: 'ABC123',
          registeredProvince: 'BC'
        },
        equipmentDetails: 'Tent',
        smsOptIn: true,
        occupants: { totalAdult: 2, totalSenior: 0, totalYouth: 1, totalChild: 0 },
        hasNonResidents: true,
        nonResidents: { adult: 1, youth: 0, child: 0 },
        userIsPrimaryOccupant: false,
        alternateOccupant: {
          firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.invalid', mobilePhone: '250 555 1234', homePhone: '',
          streetAddress: '1 Main St', unitNumber: '', city: 'Victoria', postalCode: 'V8V 1A1', province: 'British Columbia', country: 'Canada'
        }
      }
    } as any;
    component.cartItem = {
      feeInformation: { total: 25.5 },
      vehicleInformation: [{ licensePlate: '', licensePlateRegistrationRegion: '' }],
      smsOptIn: false
    } as any;
    apiService.post.and.returnValue(of({ success: true }) as any);
    checkoutInstance.createToken.and.callFake((callback: (result: any) => void) => {
      callback({ token: 'token-1' });
    });

    component.onSubmit();

    expect(apiService.post).toHaveBeenCalledWith('transactions', jasmine.objectContaining({
      namedOccupant: {
        contactInfo: {
          streetAddress: '12 Main Street',
          city: 'Victoria',
          postalCode: 'V8W 1A1',
          province: 'British Columbia',
          country: 'Canada'
        }
      },
      vehicleInformation: [{
        licensePlate: 'ABC123',
        licensePlateRegistrationRegion: 'BC'
      }],
      equipmentInformation: 'Tent',
      smsOptIn: true,
      partyInformation: { adult: 2, senior: 0, youth: 1, child: 0 },
      nonResidents: { adult: 1, youth: 0, child: 0 },
      alternateOccupant: {
        firstName: 'Ada',
        lastName: 'Lovelace',
        contactInfo: {
          email: 'ada@example.invalid', mobilePhone: '+12505551234', homePhone: '',
          streetAddress: '1 Main St', unitNumber: '', city: 'Victoria', postalCode: 'V8V 1A1',
          province: 'British Columbia', country: 'Canada'
        }
      }
    }));
  });

  it('allows another attempt when the transaction is declined', () => {
    apiService.post.and.returnValues(
      of({ success: false }) as any,
      of({ success: true }) as any
    );
    checkoutInstance.createToken.and.callFake((callback: (result: any) => void) => {
      callback({ token: 'token-1' });
    });

    component.onSubmit();
    component.onSubmit();

    expect(checkoutInstance.createToken).toHaveBeenCalledTimes(2);
    expect(apiService.post).toHaveBeenCalledTimes(2);
    expect(component.paymentSucceeded()).toBeTrue();
  });

  it('stops accepting payments after three declined attempts', () => {
    apiService.post.and.returnValue(of({ success: false }) as any);
    checkoutInstance.createToken.and.callFake((callback: (result: any) => void) => {
      callback({ token: 'token-1' });
    });

    component.onSubmit();
    expect(component.attemptsRemaining()).toBe(2);
    component.onSubmit();
    expect(component.attemptsRemaining()).toBe(1);
    component.onSubmit();

    expect(component.attemptsRemaining()).toBe(0);
    expect(component.attemptsSpent()).toBeTrue();
    expect(apiService.post).toHaveBeenCalledTimes(PaymentStepComponent.MAX_ATTEMPTS);

    // A fourth press must not reach the processor, and the step goes invalid so the
    // flow's Finish button is disabled.
    component.onSubmit();

    expect(apiService.post).toHaveBeenCalledTimes(PaymentStepComponent.MAX_ATTEMPTS);
    expect(component.isStepValid()).toBeFalse();
    expect(component.paymentError()).toContain('three attempts');
  });

  it('does not spend an attempt when the card never reaches the processor', () => {
    checkoutInstance.createToken.and.callFake((callback: (result: any) => void) => {
      callback({ error: { message: 'Card number is invalid' } });
    });

    component.onSubmit();

    expect(apiService.post).not.toHaveBeenCalled();
    expect(component.attemptsRemaining()).toBe(PaymentStepComponent.MAX_ATTEMPTS);
  });

  it('shows one generic message instead of the processor decline text', () => {
    apiService.post.and.returnValue(of({
      success: false,
      response: { message: 'Declined: insufficient funds at Bank of Example' }
    }) as any);
    checkoutInstance.createToken.and.callFake((callback: (result: any) => void) => {
      callback({ token: 'token-1' });
    });

    component.onSubmit();

    expect(component.paymentError()).toBe(
      'We could not process your payment. Check your card details and try again.'
    );
    expect(component.paymentError()).not.toContain('Bank of Example');
    expect(component.paymentError()).not.toContain('insufficient funds');
  });

  it('keeps the spent attempts when the visitor goes back a step and returns', () => {
    apiService.post.and.returnValue(of({ success: false }) as any);
    declines();

    component.onSubmit();
    component.onSubmit();
    expect(component.attemptsRemaining()).toBe(1);

    // Going back to equipment destroys this step; coming forward builds a new one.
    component = newPaymentStep();
    component.ngOnInit();

    expect(component.attemptsRemaining()).toBe(1);

    component.onSubmit();

    expect(component.attemptsSpent()).toBeTrue();
    expect(apiService.post).toHaveBeenCalledTimes(PaymentStepComponent.MAX_ATTEMPTS);

    component.onSubmit();

    expect(apiService.post).toHaveBeenCalledTimes(PaymentStepComponent.MAX_ATTEMPTS);
    expect(component.isStepValid()).toBeFalse();
  });

  it('keeps the API warning not to pay again instead of inviting another try', () => {
    const message = 'We could not confirm your payment. Do not pay again; contact support if your card was charged.';
    apiService.post.and.returnValue(throwError(() => ({
      status: 502,
      error: { code: 502, data: { refusal: 'payment_unconfirmed', bookingId: 'booking-1' }, msg: message }
    })) as any);
    declines();

    component.onSubmit();

    expect(component.paymentError()).toBe(message);
    expect(component.isStepValid()).toBeFalse();

    // No attempt is spent: the point is that this booking takes no further payment at all.
    component.onSubmit();

    expect(apiService.post).toHaveBeenCalledTimes(1);

    // And the warning survives a trip back through the earlier steps.
    component = newPaymentStep();
    component.ngOnInit();

    expect(component.paymentError()).toBe(message);
    expect(component.isStepValid()).toBeFalse();

    component.onSubmit();

    expect(apiService.post).toHaveBeenCalledTimes(1);
  });

  it('keeps the API message when a charge could not be reversed', () => {
    const message = 'Payment received but the booking could not be finalized, and the charge could not be reversed automatically. Contact support; do not pay again.';
    apiService.post.and.returnValue(throwError(() => ({
      status: 500,
      error: { code: 500, data: { bookingId: 'booking-1', chargeReversed: false }, msg: message }
    })) as any);
    declines();

    component.onSubmit();

    expect(component.paymentError()).toBe(message);
    expect(component.isStepValid()).toBeFalse();
  });

  it('still keeps the processor decline text off the page for an ordinary failure', () => {
    apiService.post.and.returnValue(throwError(() => ({
      status: 400,
      error: {
        code: 400,
        data: { bookingId: 'booking-1' },
        msg: 'Worldline Payment Transaction Failed: Declined, call Bank of Example'
      }
    })) as any);
    declines();

    component.onSubmit();

    expect(component.paymentError()).toBe(
      'We could not process your payment. Check your card details and try again.'
    );
    expect(component.paymentError()).not.toContain('Bank of Example');
    expect(component.attemptsRemaining()).toBe(2);
    expect(component.isStepValid()).toBeTrue();
  });

  it('uses the Cognito profile for the account billing address', () => {
    component.user = {
      sub: 'user-1',
      given_name: 'Ada',
      family_name: 'Lovelace',
      email: 'ada@example.invalid',
      'custom:streetAddress': '12 Main Street',
      'custom:unitNumber': 'Unit 4',
      'custom:city': 'Victoria',
      'custom:province': 'British Columbia',
      'custom:postalCode': 'V8W 1A1',
      'custom:country': 'Canada',
      'custom:mobilePhone': '+12505550123',
    };
    apiService.post.and.returnValue(of({ success: true }) as any);
    checkoutInstance.createToken.and.callFake((callback: (result: any) => void) => {
      callback({ token: 'token-1' });
    });

    component.onSubmit();

    expect(apiService.post).toHaveBeenCalledWith('transactions', jasmine.objectContaining({
      billingName: 'Ada Lovelace',
      email: 'ada@example.invalid',
      address1: '12 Main Street',
      address2: 'Unit 4',
      city: 'Victoria',
      province: 'BC',
      postalCode: 'V8W 1A1',
      country: 'CA',
      phoneNumber: '+12505550123',
    }));
  });

  it('requires complete account billing details before tokenizing', () => {
    component.user = {
      sub: 'user-1',
      given_name: 'Ada',
      family_name: 'Lovelace',
      email: 'ada@example.invalid',
    };

    component.onSubmit();

    expect(checkoutInstance.createToken).not.toHaveBeenCalled();
    expect(apiService.post).not.toHaveBeenCalled();
    expect(component.paymentError()).toContain('billing information');
  });

  it('requires valid separate billing details before tokenizing', () => {
    component.billingAddressOption = 'different';
    component.alternateBillingDetails = {
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'not-an-email',
      address1: '12 Main Street',
      address2: '',
      city: 'Victoria',
      province: 'British Columbia',
      postalCode: 'V8W 1A1',
      country: 'Canada',
      phoneNumber: '+12505550123',
    };

    component.onSubmit();

    expect(checkoutInstance.createToken).not.toHaveBeenCalled();
    expect(apiService.post).not.toHaveBeenCalled();
    expect(component.paymentError()).toContain('billing information');
  });

  it('submits independently entered billing details when selected', () => {
    component.billingAddressOption = 'different';
    component.alternateBillingDetails = {
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.invalid',
      address1: '12 Main Street',
      address2: 'Unit 4',
      city: 'Victoria',
      province: 'British Columbia',
      postalCode: 'V8W 1A1',
      country: 'Canada',
      phoneNumber: '+12505550123',
    };
    apiService.post.and.returnValue(of({ success: true }) as any);
    checkoutInstance.createToken.and.callFake((callback: (result: any) => void) => {
      callback({ token: 'token-1' });
    });

    component.onSubmit();

    expect(apiService.post).toHaveBeenCalledWith('transactions', jasmine.objectContaining({
      billingName: 'Ada Lovelace',
      email: 'ada@example.invalid',
      address1: '12 Main Street',
      province: 'BC',
      country: 'CA',
      phoneNumber: '+12505550123',
      cardholderName: 'Test Cardholder',
    }));
  });

  it('clears processing state and reports tokenization errors', () => {
    checkoutInstance.createToken.and.callFake((callback: (result: any) => void) => {
      callback({ error: { message: 'Invalid card' } });
    });
    const processing: boolean[] = [];
    component.processingChange.subscribe(value => processing.push(value));

    component.onSubmit();

    expect(processing).toEqual([true, false]);
    expect(component.isProcessing()).toBeFalse();
    expect(component.paymentError()).toBe('Invalid card');
    expect(apiService.post).not.toHaveBeenCalled();
  });

  it('clears processing state when the transaction request fails', () => {
    apiService.post.and.returnValue(throwError(() => ({
      error: { message: 'Transaction rejected' }
    })) as any);
    checkoutInstance.createToken.and.callFake((callback: (result: any) => void) => {
      callback({ token: 'token-1' });
    });
    const processing: boolean[] = [];
    component.processingChange.subscribe(value => processing.push(value));

    component.onSubmit();

    expect(processing).toEqual([true, false]);
    expect(component.isProcessing()).toBeFalse();
    expect(component.paymentError()).toBe(
      'We could not process your payment. Check your card details and try again.'
    );
    expect(component.paymentError()).not.toContain('Transaction rejected');
  });

  it('ignores repeated submits while tokenization is in progress', () => {
    component.onSubmit();
    component.onSubmit();

    expect(checkoutInstance.createToken).toHaveBeenCalledTimes(1);
    expect(component.isProcessing()).toBeTrue();
  });
});
