import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { StepperService } from '../../../services/stepper.service';

@Component({
  selector: 'app-agreements-step',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './agreements-step.component.html',
})
export class AgreementsStepComponent implements OnInit, OnDestroy {
  @Input() form: FormGroup | null = null;

  @Output() stepValidated = new EventEmitter<boolean>();

  private formSubscription: Subscription | null = null;

  constructor(private stepperService: StepperService) {}

  ngOnInit(): void {
    this.formSubscription = this.form?.valueChanges.subscribe(() => this.validateStep()) ?? null;
    this.validateStep();
  }

  ngOnDestroy(): void {
    this.formSubscription?.unsubscribe();
  }

  private validateStep(): void {
    const isValid = !!this.form?.get('acknowledgePolicies')?.value;
    this.stepperService.markStepValid('agreements', isValid);
    this.stepValidated.emit(isValid);
  }
}
