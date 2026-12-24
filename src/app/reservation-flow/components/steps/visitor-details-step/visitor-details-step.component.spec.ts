import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup } from '@angular/forms';
import { provideRouter, Router } from '@angular/router';

import { VisitorDetailsStepComponent } from './visitor-details-step.component';
import { StepperService } from '../../../services/stepper.service';
import { getBookingCompletionDetails } from '../../../../utils/reservation-form.utils';

describe('VisitorDetailsStepComponent', () => {
  const party = (totalAdult: number, totalSenior: number, totalYouth: number, totalChild: number) =>
    ({ totalAdult, totalSenior, totalYouth, totalChild });

  const buildForm = (occupants = party(2, 1, 1, 0)) => new FormGroup({
    smsOptIn: new FormControl(false),
    userIsPrimaryOccupant: new FormControl(true),
    occupants: new FormGroup({
      totalAdult: new FormControl(occupants.totalAdult),
      totalSenior: new FormControl(occupants.totalSenior),
      totalYouth: new FormControl(occupants.totalYouth),
      totalChild: new FormControl(occupants.totalChild)
    })
  });

  const someoneElse = {
    firstName: ' Ada ', lastName: 'Lovelace ', email: ' ada@example.invalid ', mobilePhone: '250 555 1234', homePhone: '',
    streetAddress: '1 Main St ', unitNumber: '', city: 'Victoria', postalCode: 'V8V 1A1', province: 'British Columbia', country: 'Canada'
  };

  const setup = (occupants?: ReturnType<typeof party>) => {
    const stepper = jasmine.createSpyObj<StepperService>('StepperService', ['markStepValid']);
    const component = new VisitorDetailsStepComponent(stepper, jasmine.createSpyObj<Router>('Router', ['navigate']));
    component.form = buildForm(occupants);
    component.user = {};
    component.ngOnInit();
    const set = (path: string, value: unknown) => component.form!.get(path)!.setValue(value);
    const valid = () => stepper.markStepValid.calls.mostRecent().args[1];
    return { component, set, valid, payload: () => getBookingCompletionDetails(component.form!.value) };
  };

  it('is valid by default: all residents, booking for me', () => {
    const { valid, payload } = setup();

    expect(valid()).toBeTrue();
    expect(payload().nonResidents).toEqual({ adult: 0, youth: 0, child: 0 });
    expect(payload().alternateOccupant).toBeNull();
  });

  it('requires a party of 1 to 10 people', () => {
    const { set, valid } = setup();

    set('occupants', party(0, 0, 0, 0));
    expect(valid()).toBeFalse();

    set('occupants', party(6, 0, 5, 0));
    expect(valid()).toBeFalse();

    set('occupants', party(0, 0, 0, 1));
    expect(valid()).toBeTrue();
  });

  it('requires at least one non-resident, each group capped by the party', () => {
    const { set, valid } = setup(party(1, 1, 1, 0));

    set('hasNonResidents', true);
    expect(valid()).toBeFalse();

    set('nonResidents', { adult: 2, youth: 1, child: 0 });
    expect(valid()).toBeTrue();

    set('nonResidents.child', 1);
    expect(valid()).toBeFalse();

    set('nonResidents.child', 0);
    set('nonResidents.youth', 2);
    expect(valid()).toBeFalse();

    set('nonResidents.youth', 1);
    set('occupants.totalSenior', 0);
    expect(valid()).toBeFalse();

    set('hasNonResidents', false);
    expect(valid()).toBeTrue();
  });

  it('requires contact and address details, not unit or alternative phone, for someone else', () => {
    const { set, valid } = setup();

    set('userIsPrimaryOccupant', false);
    expect(valid()).toBeFalse();

    set('alternateOccupant', someoneElse);
    expect(valid()).toBeTrue();

    for (const field of ['firstName', 'lastName', 'email', 'mobilePhone', 'streetAddress', 'city', 'postalCode', 'province', 'country']) {
      set(`alternateOccupant.${field}`, ['province', 'country'].includes(field) ? '' : ' ');
      expect(valid()).withContext(field).toBeFalse();
      set(`alternateOccupant.${field}`, someoneElse[field as keyof typeof someoneElse]);
    }

    set('alternateOccupant.email', 'not-an-email');
    expect(valid()).toBeFalse();
    set('alternateOccupant.email', someoneElse.email);

    set('alternateOccupant.homePhone', '12');
    expect(valid()).toBeFalse();

    set('userIsPrimaryOccupant', true);
    expect(valid()).toBeTrue();
  });

  it('sends party, non-residents per group and the other person in the completion payload', () => {
    const { set, payload } = setup();
    set('hasNonResidents', true);
    set('nonResidents', { adult: 2, youth: 1, child: 0 });
    set('userIsPrimaryOccupant', false);
    set('alternateOccupant', { ...someoneElse, unitNumber: ' 4B', homePhone: '+44 7911 123456' });

    expect(payload()).toEqual(jasmine.objectContaining({
      partyInformation: { adult: 2, senior: 1, youth: 1, child: 0 },
      nonResidents: { adult: 2, youth: 1, child: 0 },
      alternateOccupant: {
        firstName: 'Ada',
        lastName: 'Lovelace',
        contactInfo: {
          email: 'ada@example.invalid', mobilePhone: '+12505551234', homePhone: '+447911123456',
          streetAddress: '1 Main St', unitNumber: '4B', city: 'Victoria', postalCode: 'V8V 1A1',
          province: 'British Columbia', country: 'Canada'
        }
      }
    }));
  });

  it('drops hidden non-resident and someone-else answers from the payload', () => {
    const { component, set } = setup();
    set('hasNonResidents', true);
    set('nonResidents', { adult: 2, youth: 0, child: 0 });
    set('userIsPrimaryOccupant', false);
    set('alternateOccupant', someoneElse);

    set('hasNonResidents', false);
    set('userIsPrimaryOccupant', true);

    // The raw value still holds the hidden answers, so the mapping must ignore them itself.
    for (const value of [component.form!.value, component.form!.getRawValue()]) {
      expect(getBookingCompletionDetails(value).nonResidents).toEqual({ adult: 0, youth: 0, child: 0 });
      expect(getBookingCompletionDetails(value).alternateOccupant).toBeNull();
    }
  });

  it('shows the follow-up fields when the user picks non-residents and someone else', async () => {
    const stepper = jasmine.createSpyObj<StepperService>('StepperService', ['markStepValid']);
    await TestBed.configureTestingModule({
      imports: [VisitorDetailsStepComponent],
      providers: [{ provide: StepperService, useValue: stepper }, provideRouter([])]
    }).compileComponents();
    const fixture = TestBed.createComponent(VisitorDetailsStepComponent);
    fixture.componentRef.setInput('form', buildForm());
    fixture.componentRef.setInput('user', {});
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const labels = () => Array.from(page.querySelectorAll('label')).map(label => label.textContent?.replace('*', '').trim());

    expect(page.querySelector('a[href="/account-details"]')?.textContent).toBe('account settings');
    expect(page.querySelector('#nonResident-adult')).toBeNull();

    (page.querySelector('#residencyNonResidents') as HTMLInputElement).click();
    (page.querySelector('#bookingForSomeoneElse') as HTMLInputElement).click();
    fixture.detectChanges();

    expect(page.querySelector('#nonResident-adult')).not.toBeNull();
    expect(page.querySelector('#nonResidentTotalError')).toBeNull();

    page.querySelector('#nonResident-adult')!.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(page.querySelector('#nonResidentTotalError')).not.toBeNull();
    expect(labels()).toEqual(jasmine.arrayContaining(['First name', 'Street address', 'Province, state or territory', 'Country']));
    expect(page.querySelector('a[href="/account-details"]')).toBeNull();
    expect(stepper.markStepValid.calls.mostRecent().args).toEqual(['visitors-details', false]);
    fixture.destroy();
  });
});
