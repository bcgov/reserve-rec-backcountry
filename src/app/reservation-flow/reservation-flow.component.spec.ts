import { ChangeDetectorRef, ElementRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { ReservationFlowComponent } from './reservation-flow.component';
import { CartItem, CartService } from '../services/cart.service';
import { AuthService } from '../services/auth.service';
import { BookingService } from '../services/booking.service';
import { FeatureFlagService } from '../services/feature-flag.service';
import { StepId, StepperService } from './services/stepper.service';
import { WaitingRoomService } from '@digitalspace/reserve-rec-shared/waiting-room';

describe('ReservationFlowComponent', () => {
  const createCartItem = (): CartItem => ({
    id: 'item-1',
    geozoneName: 'Test Park',
    activityId: 'activity-1',
    activityName: 'Test Activity',
    collectionId: 'collection-1',
    activityType: 'dayuse',
    dateRange: ['2026-11-06', '2026-11-06'],
    startDate: '2026-11-06',
    endDate: '2026-11-06',
    namedOccupant: { firstName: 'Test', lastName: 'User' },
    occupants: { totalAdult: 1, totalSenior: 0, totalYouth: 0, totalChild: 0 },
    vehicleInformation: [{ licensePlate: '', licensePlateRegistrationRegion: '' }],
    feeInformation: { registrationFees: 0, transactionFees: 0, tax: 0, total: 25 },
    detailsStepCompleted: true,
    agreementsStepCompleted: true,
    visitorDetailsStepCompleted: true,
    equipmentStepCompleted: true,
    paymentStepCompleted: false,
    areAllStepsCompleted: false,
    bookingId: 'booking-1',
    sessionId: 'session-1'
  });

  const createFlow = (currentStepId: StepId, paymentsEnabled: boolean) => {
    const item = createCartItem();
    const cartService = {
      items: () => [item],
      updateCartItem: jasmine.createSpy('updateCartItem'),
      cartTimerIsActive: signal(true)
    };
    const bookingService = jasmine.createSpyObj<BookingService>('BookingService', ['completeBooking']);
    bookingService.completeBooking.and.resolveTo({});
    const featureFlagService = {
      isEnabled: jasmine.createSpy('isEnabled').and.returnValue(paymentsEnabled)
    };
    TestBed.configureTestingModule({
      providers: [{ provide: FeatureFlagService, useValue: featureFlagService }]
    });
    const stepperService = TestBed.inject(StepperService);
    stepperService.currentStepIndex.set(stepperService.getSteps().findIndex(step => step.id === currentStepId));
    stepperService.markStepValid(currentStepId, true);
    spyOn(stepperService, 'goNext').and.returnValue(true);
    const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    const changeDetectorRef = jasmine.createSpyObj<ChangeDetectorRef>('ChangeDetectorRef', ['detectChanges']);
    const elementRef = { nativeElement: { remove: jasmine.createSpy('remove') } };
    const authService = { getCurrentUser: () => ({ sub: 'user-1' }) };

    const component = new ReservationFlowComponent(
      changeDetectorRef,
      elementRef as unknown as ElementRef,
      router,
      stepperService,
      cartService as unknown as CartService,
      authService as unknown as AuthService,
      bookingService,
      featureFlagService as unknown as FeatureFlagService,
      jasmine.createSpyObj<WaitingRoomService>('WaitingRoomService', ['buildWaitingRoomUrl'])
    );
    component.cartItems = [item];
    const redirect = spyOn(component as any, 'redirectToConfirmation');

    return { component, item, stepperService, cartService, bookingService, redirect };
  };

  it('finalizes and redirects after Equipment when payment is not required', async () => {
    const { component, bookingService, redirect } = createFlow('equipment', false);

    await component.onStepCompleted(true);

    expect(bookingService.completeBooking).toHaveBeenCalledWith(
      'booking-1',
      jasmine.objectContaining({ sessionId: 'session-1' })
    );
    expect(redirect).toHaveBeenCalledOnceWith('booking-1');
  });

  it('advances to Payment from Equipment when a positive payment is required', async () => {
    const { component, stepperService, bookingService, item } = createFlow('equipment', true);

    await component.onStepCompleted(true);

    expect(item.equipmentStepCompleted).toBeTrue();
    expect(stepperService.goNext).toHaveBeenCalled();
    expect(bookingService.completeBooking).not.toHaveBeenCalled();
  });

  it('redirects after successful payment without completing the booking twice', async () => {
    const { component, item, bookingService, redirect, cartService } = createFlow('payment', true);
    component.currentBookingId = item.bookingId;

    await component.onStepCompleted(true);

    expect(item.paymentStepCompleted).toBeTrue();
    expect(component.canProceed()).toBeFalse();
    expect(bookingService.completeBooking).not.toHaveBeenCalled();
    expect(redirect).toHaveBeenCalledOnceWith('booking-1');
    expect(cartService.cartTimerIsActive()).toBeFalse();
  });

  it('delegates Finish on the Payment step to the payment component', () => {
    const { component } = createFlow('payment', true);
    const onSubmit = jasmine.createSpy('onSubmit');
    (component as any).paymentStepComponent = { onSubmit };

    component.proceedToNext();

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(component.isSubmitting).toBeFalse();
  });

  it('marks Agreements completed and advances on Continue', () => {
    const { component, item, stepperService } = createFlow('agreements', false);
    item.agreementsStepCompleted = false;

    component.proceedToNext();

    expect(item.agreementsStepCompleted).toBeTrue();
    expect(stepperService.goNext).toHaveBeenCalled();
  });

  it('does not count the booking complete while Agreements is outstanding', async () => {
    const { component, item, cartService } = createFlow('equipment', false);
    item.agreementsStepCompleted = false;

    await component.onStepCompleted(true);

    expect(cartService.updateCartItem).toHaveBeenCalledWith(
      'item-1',
      jasmine.objectContaining({ areAllStepsCompleted: false })
    );
  });

  it('labels the back button on Agreements as a return to details', () => {
    const { component } = createFlow('agreements', false);

    expect(component.getBackButtonLabel()).toBe('Back to details');
  });

  it('labels the back button on Occupant details as a return to agreements', () => {
    const { component } = createFlow('visitors-details', false);

    expect(component.getBackButtonLabel()).toBe('Back to agreements');
  });

  it('labels the back button on Equipment as a return to visitor details', () => {
    const { component } = createFlow('equipment', false);

    expect(component.getBackButtonLabel()).toBe('Back to visitor details');
  });

  it('keeps the cart item and summary in step with an edited party', () => {
    const { component, item } = createFlow('visitors-details', false);
    (component as any).initializeFromCart(item);

    component.form.get('occupants')!.patchValue({ totalAdult: 2, totalChild: 3 });

    expect(item.occupants).toEqual({ totalAdult: 2, totalSenior: 0, totalYouth: 0, totalChild: 3 });
    expect(component.bookingSummary.numberOfOccupants).toBe(5);
  });
});
