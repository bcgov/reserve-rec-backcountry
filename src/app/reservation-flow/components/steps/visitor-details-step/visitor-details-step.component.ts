import { LowerCasePipe } from '@angular/common';
import { Component, Input, Output, EventEmitter, OnInit, OnDestroy } from '@angular/core';

import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, FormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { NgdsFormsModule } from '@digitalspace/ngds-forms';
import { Subscription } from 'rxjs';
import { StepperService } from '../../../services/stepper.service';
import { CartItem } from '../../../../services/cart.service';
import { Utils } from '../../../../utils/utils';
import { normalizePhone } from '../../../../utils/phone-utils';
import { Router, RouterLink } from '@angular/router';
import { AccountInfo, AccountInfoComponent } from '../../../../shared/components/account-info/account-info.component';
import { COUNTRIES, PROVINCES_STATES } from '../../../../data/geographical.data';

const MAX_PARTY_SIZE = 10;
const NAME_MAX_LENGTH = 100;

const notBlank = Validators.pattern(/\S/);

function optionalPhone(control: AbstractControl): ValidationErrors | null {
  const value = String(control.value ?? '').trim();
  return !value || normalizePhone(value) ? null : { pattern: true };
}

function atLeastOneNonResident(group: AbstractControl): ValidationErrors | null {
  const { adult, youth, child } = group.value || {};
  return (Number(adult) || 0) + (Number(youth) || 0) + (Number(child) || 0) >= 1 ? null : { atLeastOne: true };
}

// The payload trims, so surrounding spaces should not fail the check.
function trimmedEmail(control: AbstractControl): ValidationErrors | null {
  return Validators.email(new FormControl(String(control.value ?? '').trim()));
}

const requiredText = (maxLength?: number) =>
  [Validators.required, notBlank, ...(maxLength ? [Validators.maxLength(maxLength)] : [])];

@Component({
  selector: 'app-visitor-details-step',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    FormsModule,
    NgdsFormsModule,
    RouterLink,
    LowerCasePipe,
    AccountInfoComponent
  ],
  templateUrl: './visitor-details-step.component.html',
  styleUrl: './visitor-details-step.component.scss'
})
export class VisitorDetailsStepComponent implements OnInit, OnDestroy {
  @Input() form: FormGroup | null = null;
  @Input() cartItem: CartItem | null = null;
  @Input() bookingSummary: any = null;
  @Input() user: any = null;

  @Output() stepCompleted = new EventEmitter<boolean>();
  @Output() stepValidated = new EventEmitter<boolean>();

  public utils = Utils;
  public smsOptIn = false;
  public readonly maxPartySize = MAX_PARTY_SIZE;
  public readonly countOptions = Array.from({ length: MAX_PARTY_SIZE + 1 }, (_, i) => i);
  public readonly partyFields = [
    { key: 'totalAdult', label: 'Adult (16+)' },
    { key: 'totalYouth', label: 'Youth (6–15)' },
    { key: 'totalChild', label: 'Child (0–5)' }
  ];
  public readonly nonResidentFields = [
    { key: 'adult', label: 'Adult (16+)', plural: 'adults' },
    { key: 'youth', label: 'Youth (6–15)', plural: 'youth' },
    { key: 'child', label: 'Child (0–5)', plural: 'children' }
  ];
  public readonly addressSelects = [
    { key: 'province', label: 'Province, state or territory', options: PROVINCES_STATES },
    { key: 'country', label: 'Country', options: COUNTRIES }
  ];
  public readonly phoneFormatMessage = 'Enter a valid phone number, e.g. +1 (250) 555-1234, or +44 7911 123456 outside Canada and the US';
  private formSub?: Subscription;

  constructor(private stepperService: StepperService, private router: Router) {}

  ngOnInit(): void {
    this.smsOptIn = Boolean(this.form?.get('smsOptIn')?.value);

    // SMS reminders require a mobile phone on the account. If there isn't one,
    // force the opt-in off so a stale 'true' from elsewhere can't sneak through.
    if (!this.hasMobilePhone()) {
      this.smsOptIn = false;
      this.form?.patchValue({ smsOptIn: false }, { emitEvent: false });
    }

    this.initializeOccupantControls();
    this.syncConditionalControls();
    this.formSub = this.form?.valueChanges.subscribe(() => {
      this.syncConditionalControls();
      this.validateStep();
    });
    this.validateStep();
  }

  ngOnDestroy(): void {
    this.formSub?.unsubscribe();
  }

  private initializeOccupantControls(): void {
    if (!this.form) return;

    if (!this.form.get('userIsPrimaryOccupant')) {
      this.form.addControl('userIsPrimaryOccupant', new FormControl(true, { nonNullable: true }));
    }
    if (!this.form.get('hasNonResidents')) {
      this.form.addControl('hasNonResidents', new FormControl(false, { nonNullable: true }));
    }
    if (!this.form.get('nonResidents')) {
      this.form.addControl('nonResidents', new FormGroup({
        adult: new FormControl(0, this.notMoreThanParty('totalAdult', 'totalSenior')),
        youth: new FormControl(0, this.notMoreThanParty('totalYouth')),
        child: new FormControl(0, this.notMoreThanParty('totalChild'))
      }, { validators: atLeastOneNonResident }));
    }
    if (!this.form.get('alternateOccupant')) {
      this.form.addControl('alternateOccupant', new FormGroup({
        firstName: new FormControl('', requiredText(NAME_MAX_LENGTH)),
        lastName: new FormControl('', requiredText(NAME_MAX_LENGTH)),
        email: new FormControl('', [...requiredText(), trimmedEmail]),
        mobilePhone: new FormControl('', [...requiredText(), optionalPhone]),
        homePhone: new FormControl('', [optionalPhone]),
        streetAddress: new FormControl('', requiredText()),
        unitNumber: new FormControl(''),
        city: new FormControl('', requiredText()),
        postalCode: new FormControl('', requiredText()),
        province: new FormControl('', Validators.required),
        country: new FormControl('', Validators.required)
      }));
    }
  }

  // Disabled controls drop out of form.value and validity, so a hidden section never blocks Continue.
  private syncConditionalControls(): void {
    if (!this.form) return;
    const nonResidents = this.form.get('nonResidents') as FormGroup;
    this.setEnabled(nonResidents, this.form.get('hasNonResidents')?.value === true);
    this.setEnabled(this.form.get('alternateOccupant'), this.form.get('userIsPrimaryOccupant')?.value === false);
    // The caps follow the party counts, which change outside these controls.
    Object.values(nonResidents.controls).forEach(control => control.updateValueAndValidity({ emitEvent: false }));
  }

  private setEnabled(control: AbstractControl | null, enabled: boolean): void {
    if (!control || control.enabled === enabled) return;
    if (enabled) {
      control.enable({ emitEvent: false });
    } else {
      control.disable({ emitEvent: false });
    }
  }

  // Seniors are not shown on this page but are adults (16+) in the party.
  private notMoreThanParty(...partyKeys: string[]): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
      const max = this.partyCount(...partyKeys);
      return (Number(control.value) || 0) <= max ? null : { max: { max } };
    };
  }

  private partyCount(...keys: string[]): number {
    const occupants = this.form?.get('occupants')?.value || {};
    return keys.reduce((total, key) => total + (Number(occupants[key]) || 0), 0);
  }

  get partyTotal(): number {
    return this.partyCount('totalAdult', 'totalSenior', 'totalYouth', 'totalChild');
  }

  get partySizeValid(): boolean {
    return this.partyTotal >= 1 && this.partyTotal <= MAX_PARTY_SIZE;
  }

  get showNonResidentTotalError(): boolean {
    const nonResidents = this.form?.get('nonResidents');
    return !!nonResidents?.hasError('atLeastOne') && (nonResidents.dirty || nonResidents.touched);
  }

  showError(path: string): boolean {
    const control = this.form?.get(path);
    return !!control?.touched && !!control.invalid;
  }

  isStepValid(): boolean {
    if (!this.form) return false;
    return this.partySizeValid &&
      !this.form.get('nonResidents')?.invalid &&
      !this.form.get('alternateOccupant')?.invalid;
  }

  validateStep(): void {
    const isValid = this.isStepValid();
    this.stepperService.markStepValid('visitors-details', isValid);
    this.stepValidated.emit(isValid);
  }

  control(path: string): FormControl {
    return this.form?.get(path) as FormControl;
  }

  hasMobilePhone(): boolean {
    const mobile = this.user?.['custom:mobilePhone'];
    return typeof mobile === 'string' && mobile.trim().length > 0;
  }

  get accountInfo(): AccountInfo {
    const address = this.formatAddress();
    const city = address['city'] || this.user?.['custom:city'] || '';
    const province = address['province'] || this.user?.['custom:province'] || '';
    const postalCode = address['postalCode'] || this.user?.['custom:postalCode'] || '';

    return {
      fullName: `${this.user?.given_name || 'N/A'} ${this.user?.family_name || ''}`,
      email: this.user?.email || 'N/A',
      addressLines: [
        address['streetAddress'] || this.user?.['custom:streetAddress'] || 'N/A',
        [city, province].filter(Boolean).join(city && province ? ', ' : '') +
          (postalCode ? ` ${postalCode}` : ''),
        address['country'] || this.user?.['custom:country'] || ''
      ],
      phoneHeading: 'Phone number',
      phones: [
        { label: 'Mobile', value: this.utils.formatPhone(this.user?.['custom:mobilePhone']) || 'N/A' },
        { label: 'Alternate', value: this.utils.formatPhone(this.user?.['custom:secondaryNumber']) || 'N/A' }
      ]
    };
  }

  formatAddress() {
    let address = {};

    // Parse the BCSC address JSON string into an object
    if (typeof this.user?.address ==='string') {
      try {
        address = JSON.parse(this.user.address);
      } catch (e) {
        console.warn('Failed to parse this.user address JSON:', e);
      }
    } else if (typeof this.user?.address === 'object' && this.user.address !== null) {
      address = this.user.address;
    }

    // Don't shorten CANADA to CA when it comes from BCSC
    if (address?.['country'] === 'CA') {
      address['country'] = 'CANADA'
    } else {
      address['country'] = '';
    }

    // Convert the Cognito customAttributes or BCSC address items to an object
    const parts = {
      streetAddress: '',
      city: '',
      province: '',
      postalCode: '',
      country: '',
    };

    if (this.user?.streetAddress) {
      parts.streetAddress = this.user.streetAddress;
    } else if (address?.['street_address']) {
      parts.streetAddress = address?.['street_address'];
    }

    if (this.user?.city) {
      parts.city = this.user.city;
    } else if (address?.['locality']) {
      parts.city = address?.['locality'];
    }

    if (this.user?.province) {
      parts.province = this.user.province;
    } else if (address?.['region']) {
      parts.province = address?.['region'];
    }

    if (this.user?.postalCode) {
      parts.postalCode = this.user.postalCode;
    } else if (address?.['postal_code']) {
      parts.postalCode = address?.['postal_code'];
    }

    if (this.user?.country) {
      parts.country = this.user.country;
    } else if (address?.['country']) {
      parts.country = address?.['country'];
    }

    return parts
  }

  onSmsOptInChange(): void {
    // Store the SMS opt-in preference
    if (this.form) {
      this.form.patchValue({ smsOptIn: this.smsOptIn });
    }
  }

  goToNext(): void {
    // Mark step as completed and proceed to next
    this.stepCompleted.emit(true);
    if (this.cartItem) {
      this.cartItem.visitorDetailsStepCompleted = true;
    }
    this.stepperService.goNext();
  }

  goToPrevious(): void {
    this.stepperService.goPrevious();
  }

  onAddPhoneNumber(): void {
    this.router.navigate(['/account-details'], { fragment: 'editContact' });
  }
}
