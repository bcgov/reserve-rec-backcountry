import { Injectable, signal, WritableSignal, inject } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { FeatureFlagService } from '../../services/feature-flag.service';
import type { CartItem } from '../../services/cart.service';

export type StepId = 'confirm-details' | 'agreements' | 'visitors-details' | 'equipment' | 'payment';

export const STEP_COMPLETION_FLAGS = {
  'confirm-details': 'detailsStepCompleted',
  'agreements': 'agreementsStepCompleted',
  'visitors-details': 'visitorDetailsStepCompleted',
  'equipment': 'equipmentStepCompleted',
  'payment': 'paymentStepCompleted'
} as const satisfies Record<StepId, keyof CartItem>;

export interface StepConfig {
  id: StepId;
  title: string;
  description?: string;
  isCompleted: boolean;
  isValid: boolean;
  isActive: boolean;
  canNavigateTo: boolean;
}

export interface CartItemProgress {
  id: string | number;
  bookingConfirmed: boolean;
}

export interface PaymentProgress {
  attempts: number;
  blockedMessage: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class StepperService {
  private featureFlagService = inject(FeatureFlagService);
  private cartItemProgress: Map<string | number, CartItemProgress> = new Map<string | number, CartItemProgress>();
  private completedSteps: Map<string | number, Set<number>> = new Map<string | number, Set<number>>();
  private currentCartItemId: string | number | null = null;
  private isTransitioning = false;
  // Payment state is held per booking rather than in the payment step: the flow's @switch
  // destroys that component whenever the visitor goes back, and neither the attempt count
  // nor a do-not-pay-again outcome may be lost with it.
  private paymentProgress: Map<string, PaymentProgress> = new Map<string, PaymentProgress>();

  private getStepsConfig(): StepConfig[] {
    const baseSteps: StepConfig[] = [
      {
        id: 'confirm-details',
        title: 'Details',
        description: 'Entry/exit points and activity details',
        isCompleted: false,
        isValid: false,
        isActive: true,
        canNavigateTo: true
      },
      {
        id: 'agreements',
        title: 'Agreements',
        description: 'Park policies and visitor guidelines',
        isCompleted: false,
        isValid: false,
        isActive: false,
        canNavigateTo: false
      },
      {
        id: 'visitors-details',
        title: 'Occupant details',
        description: 'Account information confirmation',
        isCompleted: false,
        isValid: false,
        isActive: false,
        canNavigateTo: false
      },
      {
        id: 'equipment',
        title: 'Equipment',
        description: 'Vehicle and equipment information',
        isCompleted: false,
        isValid: false,
        isActive: false,
        canNavigateTo: false
      }
    ];

    // Conditionally add payment step based on feature flag
    if (this.featureFlagService.isEnabled('enablePayments')) {
      baseSteps.push({
        id: 'payment',
        title: 'Payment',
        description: 'Payment information and confirmation',
        isCompleted: false,
        isValid: false,
        isActive: false,
        canNavigateTo: false
      });
    }

    return baseSteps;
  }

  private readonly steps: StepConfig[] = this.getStepsConfig();

  public currentStepIndex = signal(0);
  public stepsSignal: WritableSignal<StepConfig[]> = signal([...this.steps]);
  public currentStep$ = new BehaviorSubject<StepConfig>(this.steps[0]);

  constructor() {
    this.updateCurrentStep();
  }

  setCurrentCartItem(itemId: string | number): void {
    this.currentCartItemId = itemId;
  }

  getCurrentStep(): StepConfig {
    return this.stepsSignal()[this.currentStepIndex()];
  }

  currentStepId(): StepId {
    return this.getCurrentStep().id;
  }

  getSteps(): StepConfig[] {
    return this.stepsSignal();
  }

  canGoNext(): boolean {
    const currentStep = this.getCurrentStep();
    return currentStep.isValid && this.currentStepIndex() < this.stepsSignal().length - 1;
  }

  canGoPrevious(): boolean {
    return this.currentStepIndex() > 0;
  }

  goNext(): boolean {
    if (this.isTransitioning || !this.canGoNext()) {
      return false;
    }

    this.isTransitioning = true;
    this.markStepCompleted(this.currentStepIndex());
    this.currentStepIndex.set(this.currentStepIndex() + 1);
    this.updateStepNavigation();
    this.updateCurrentStep();
    this.scrollToTop();

    setTimeout(() => {
      this.isTransitioning = false;
    }, 50);

    return true;
  }

  goPrevious(): boolean {
    if (this.isTransitioning || !this.canGoPrevious()) {
      return false;
    }

    this.isTransitioning = true;
    this.currentStepIndex.set(this.currentStepIndex() - 1);
    this.updateStepNavigation();
    this.updateCurrentStep();
    this.scrollToTop();

    setTimeout(() => {
      this.isTransitioning = false;
    }, 50);

    return true;
  }

  goToStep(stepIndex: number): boolean {
    if (this.isTransitioning) {
      return false;
    }

    const steps = [...this.stepsSignal()];
    for (let i = 0; i <= stepIndex; i++) {
      steps[i].canNavigateTo = true;
    }
    this.stepsSignal.set(steps);

    this.isTransitioning = true;
    this.currentStepIndex.set(stepIndex);
    this.updateStepNavigation();
    this.updateCurrentStep();
    this.scrollToTop();

    setTimeout(() => {
      this.isTransitioning = false;
    }, 50);

    return true;
  }

  // Reset scroll on step transition. Without this, a user clicking Continue
  // on a long step lands mid-page on the next (often shorter) step because
  // the browser clamps scrollY to the new max — the page header appears
  // unreachable until the user manually scrolls.
  private scrollToTop(): void {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  markStepValid(stepId: StepId, isValid: boolean): void {
    const steps = [...this.stepsSignal()];
    const stepIndex = steps.findIndex(step => step.id === stepId);
    if (steps[stepIndex]) {
      steps[stepIndex].isValid = isValid;
      this.stepsSignal.set(steps);
    }
  }

  markStepCompleted(stepIndex: number): void {
    const steps = [...this.stepsSignal()];
    if (steps[stepIndex]) {
      steps[stepIndex].isCompleted = true;
      steps[stepIndex].isValid = true;
      
      if (this.currentCartItemId) {
        if (!this.completedSteps.has(this.currentCartItemId)) {
          this.completedSteps.set(this.currentCartItemId, new Set());
        }
        this.completedSteps.get(this.currentCartItemId)?.add(stepIndex);
      }
      
      if (stepIndex + 1 < steps.length) {
        steps[stepIndex + 1].canNavigateTo = true;
      }
      
      this.stepsSignal.set(steps);
    }
  }

  isStepCompletedForItem(itemId: string | number, stepIndex: number): boolean {
    const itemSteps = this.completedSteps.get(itemId);
    return itemSteps?.has(stepIndex) || false;
  }

  markCartItemComplete(itemId: string | number): void {
    this.cartItemProgress.set(itemId, {
      id: itemId,
      bookingConfirmed: true
    });
  }

  isCartItemComplete(itemId: string | number): boolean {
    return this.cartItemProgress.get(itemId)?.bookingConfirmed || false;
  }

  resetCartItemProgress(): void {
    this.cartItemProgress.clear();
  }

  getPaymentProgress(bookingId: string | null): PaymentProgress {
    return this.paymentProgress.get(bookingId ?? '') ?? { attempts: 0, blockedMessage: null };
  }

  recordPaymentAttempt(bookingId: string | null): number {
    const progress = this.getPaymentProgress(bookingId);
    const attempts = progress.attempts + 1;
    this.paymentProgress.set(bookingId ?? '', { ...progress, attempts });
    return attempts;
  }

  blockPayment(bookingId: string | null, message: string): void {
    const progress = this.getPaymentProgress(bookingId);
    this.paymentProgress.set(bookingId ?? '', { ...progress, blockedMessage: message });
  }

  private updateStepNavigation(): void {
    const steps = [...this.stepsSignal()];
    steps.forEach(step => step.isActive = false);
    
    if (steps[this.currentStepIndex()]) {
      steps[this.currentStepIndex()].isActive = true;
    }
    
    this.stepsSignal.set(steps);
  }

  private updateCurrentStep(): void {
    this.currentStep$.next(this.getCurrentStep());
  }

reset(): void {
  // Rebuild steps from config to ensure feature flags are respected
  const currentSteps = this.getStepsConfig();
  const resetSteps = currentSteps.map((step, index) => ({
    ...step,
    // Only show completed if the step is completed for current cart item
    isCompleted: this.currentCartItemId ? this.isStepCompletedForItem(this.currentCartItemId, index) : false,
    isValid: false,
    isActive: index === 0,
    canNavigateTo: true
  }));
  
  this.stepsSignal.set(resetSteps);
  this.currentStepIndex.set(0);
  this.updateCurrentStep();
}

  clearCompletedSteps(itemId: string | number): void {
  this.completedSteps.delete(itemId);
  
  // If this is the current cart item, reset the step display
  if (itemId === this.currentCartItemId) {
    const steps = [...this.stepsSignal()];
    steps.forEach(step => {
      step.isCompleted = false;
      step.isValid = false;
    });
    this.stepsSignal.set(steps);
  }
}
}
