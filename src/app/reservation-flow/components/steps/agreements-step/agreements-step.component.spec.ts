import { FormControl, FormGroup, Validators } from '@angular/forms';

import { AgreementsStepComponent } from './agreements-step.component';
import { StepperService } from '../../../services/stepper.service';

describe('AgreementsStepComponent', () => {
  const setup = () => {
    const stepper = jasmine.createSpyObj<StepperService>('StepperService', ['markStepValid']);
    const component = new AgreementsStepComponent(stepper);
    component.form = new FormGroup({
      acknowledgePolicies: new FormControl(false, [Validators.requiredTrue])
    });
    const validated: boolean[] = [];
    component.stepValidated.subscribe(isValid => validated.push(isValid));
    component.ngOnInit();
    return { component, stepper, validated };
  };

  it('keeps the step invalid until the policies are acknowledged', () => {
    const { stepper, validated } = setup();

    expect(stepper.markStepValid).toHaveBeenCalledOnceWith('agreements', false);
    expect(validated).toEqual([false]);
  });

  it('marks the step valid once the policies are acknowledged', () => {
    const { component, stepper, validated } = setup();

    component.form!.get('acknowledgePolicies')!.setValue(true);

    expect(stepper.markStepValid.calls.mostRecent().args).toEqual(['agreements', true]);
    expect(validated).toEqual([false, true]);
  });
});
