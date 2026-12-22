import { TestBed } from '@angular/core/testing';
import { FormGroup } from '@angular/forms';

import { EquipmentStepComponent } from './equipment-step.component';
import { StepperService } from '../../../services/stepper.service';
import { getBookingCompletionDetails } from '../../../../utils/reservation-form.utils';

describe('EquipmentStepComponent', () => {
  const setup = (activitySubType: string, user: any = {}) => {
    const stepper = jasmine.createSpyObj<StepperService>('StepperService', ['markStepValid']);
    const component = new EquipmentStepComponent(stepper);
    component.form = new FormGroup({});
    component.cartItem = { activitySubType } as any;
    component.user = user;
    component.ngOnInit();
    return { component, stepper };
  };

  const setVehicle = (component: EquipmentStepComponent, licensePlate: string, registeredProvince: string) =>
    component.form!.get('equipmentInfo')!.setValue({ licensePlate, registeredProvince });

  it('keeps vehicle info optional for parking passes', () => {
    const { component, stepper } = setup('vehicleParking');

    expect(component.isStepValid()).toBeTrue();
    expect(stepper.markStepValid).toHaveBeenCalledWith('equipment', true);

    setVehicle(component, 'ABC123', '');
    expect(component.isStepValid()).toBeTrue();

    setVehicle(component, 'ABC123', 'British Columbia');
    expect(component.isStepValid()).toBeTrue();
    expect(stepper.markStepValid).toHaveBeenCalledWith('equipment', true);
  });

  it('treats a parking pass as valid when the saved profile already has vehicle info', () => {
    const { component } = setup('vehicleParking', {
      'custom:licensePlate': 'ABC123',
      'custom:vehicleRegLocale': 'British Columbia'
    });

    expect(component.isStepValid()).toBeTrue();
  });

  it('selects the matching province when the saved profile has a province code', () => {
    ['BC', 'CA-BC', 'British Columbia'].forEach(savedProvince => {
      const { component } = setup('dayUse', { 'custom:vehicleRegLocale': savedProvince });

      expect(component.form!.get('equipmentInfo.registeredProvince')!.value).toBe('British Columbia');
    });

    const { component } = setup('dayUse', { 'custom:vehicleRegLocale': 'US-FL' });
    expect(component.form!.get('equipmentInfo.registeredProvince')!.value).toBe('Florida');
  });

  it('displays and submits the matching province for saved codes and names', async () => {
    const stepper = jasmine.createSpyObj<StepperService>('StepperService', ['markStepValid']);
    await TestBed.configureTestingModule({
      imports: [EquipmentStepComponent],
      providers: [{ provide: StepperService, useValue: stepper }]
    }).compileComponents();

    for (const savedProvince of ['BC', 'CA-BC', 'British Columbia']) {
      const fixture = TestBed.createComponent(EquipmentStepComponent);
      fixture.componentRef.setInput('form', new FormGroup({}));
      fixture.componentRef.setInput('user', { 'custom:vehicleRegLocale': savedProvince });
      fixture.detectChanges();

      const select: HTMLSelectElement = fixture.nativeElement.querySelector('#registeredProvince');
      expect(select.selectedOptions[0].textContent?.trim()).toBe('British Columbia');
      expect(getBookingCompletionDetails(fixture.componentInstance.form!.value).vehicleInformation)
        .toEqual([{ licensePlate: '', licensePlateRegistrationRegion: 'British Columbia' }]);
      fixture.destroy();
    }
  });

  it('keeps vehicle info optional for other passes', () => {
    const { component, stepper } = setup('dayUse');

    expect(component.isStepValid()).toBeTrue();
    expect(stepper.markStepValid).toHaveBeenCalledWith('equipment', true);
  });

  it('blocks camping gear descriptions over 240 characters', () => {
    const { component, stepper } = setup('dayUse');
    const gear = component.form!.get('equipmentDetails')!;

    gear.setValue('a'.repeat(240));
    expect(component.isStepValid()).toBeTrue();

    gear.setValue('a'.repeat(241));
    expect(component.isStepValid()).toBeFalse();
    expect(stepper.markStepValid).toHaveBeenCalledWith('equipment', false);
  });
});
