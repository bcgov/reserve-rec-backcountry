import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';

import { FormGroup, ReactiveFormsModule, FormControl, Validators } from '@angular/forms';
import { NgdsFormsModule } from '@digitalspace/ngds-forms';
import { StepperService } from '../../../services/stepper.service';
import { CartItem } from '../../../../services/cart.service';
import { CA_PROVINCES, US_STATES } from '../../../../data/geographical.data';
import { allProvinces, getProvinceNameFromCode } from '../../../../utils/address-utils';

@Component({
  selector: 'app-equipment-step',
  standalone: true,
  imports: [ReactiveFormsModule, NgdsFormsModule],
  templateUrl: './equipment-step.component.html',
  styleUrl: './equipment-step.component.scss'
})
export class EquipmentStepComponent implements OnInit {
  @Input() form: FormGroup | null = null;
  @Input() cartItem: CartItem | null = null;
  @Input() bookingSummary: any = null;
  @Input() user: any;
  
  @Output() stepCompleted = new EventEmitter<boolean>();
  @Output() stepValidated = new EventEmitter<boolean>();
  
  provincesStates: string[] = [...CA_PROVINCES, ...US_STATES, 'Other'];
  
  constructor(private stepperService: StepperService) {}
  
  ngOnInit(): void {
    this.initializeEquipmentFormControls();

    if (this.form) {
      this.form.valueChanges.subscribe(() => {
        this.validateStep();
      });
    }
    
    this.validateStep();
  }
  
  private initializeEquipmentFormControls(): void {
    if (!this.form) return;

    if (!this.form.get('equipmentInfo')) {
      // The saved province may be a name, an ISO code (CA-BC) or a short code (BC)
      const savedProvince = this.user?.['custom:vehicleRegLocale'] || '';
      const shortCodeMatch = ['CA', 'US']
        .map(country => `${country}-${savedProvince}`.toUpperCase())
        .find(code => allProvinces.some(province => province.code === code));
      this.form.addControl('equipmentInfo', new FormGroup({
        licensePlate: new FormControl(this.user?.['custom:licensePlate'] || ''),
        registeredProvince: new FormControl(getProvinceNameFromCode(shortCodeMatch || savedProvince))
      }));
    }

    if (!this.form.get('equipmentDetails')) {
      this.form.addControl('equipmentDetails', new FormControl('', [Validators.maxLength(240)]));
    }
  }

  get totalOccupants(): number {
    if (!this.cartItem?.occupants) return 0;
    const { totalAdult = 0, totalSenior = 0, totalYouth = 0, totalChild = 0 } = this.cartItem.occupants;
    return totalAdult + totalSenior + totalYouth + totalChild;
  }
  
  get totalNights(): number {
    if (!this.cartItem) return 0;
    const startDate = new Date(this.cartItem.startDate);
    const endDate = new Date(this.cartItem.endDate);
    const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }
  
  isStepValid(): boolean {
    if (!this.form) return false;
    return !!this.form.get('equipmentDetails')?.valid;
  }
  
  validateStep(): void {
    const isValid = this.isStepValid();
    this.stepperService.markStepValid('equipment', isValid);

    this.stepValidated.emit(isValid);
  }
  
  goToNext(): void {
    
    if (this.isStepValid()) {
      this.cartItem.equipmentStepCompleted = true;
      this.stepCompleted.emit(true);
    }
  }
  
  goToPrevious(): void {
    this.stepperService.goPrevious();
  }
}
