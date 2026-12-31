import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CartItem } from '../../../services/cart.service';
import { OrderSummaryComponent } from './order-summary.component';

describe('OrderSummaryComponent', () => {
  let component: OrderSummaryComponent;
  let fixture: ComponentFixture<OrderSummaryComponent>;

  function withFees(fees: Partial<CartItem['feeInformation']> | null): void {
    component.cartItem = {
      feeInformation: fees,
    } as unknown as CartItem;
    fixture.detectChanges();
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OrderSummaryComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(OrderSummaryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the tax inside the fees without adding it to the total again', () => {
    withFees({ registrationFees: 0, transactionFees: 0, tax: 7.61, total: 160 });

    expect(component.bookingTotal).toBe(160);
    expect(component.includedTax).toBe(7.61);
    expect(component.subtotal).toBe(160);
    expect(component.total).toBe(160);
    expect(text()).toContain('$7.61');
  });

  it('charges no additional tax while the fee information carries none', () => {
    withFees({ registrationFees: 0, transactionFees: 0, tax: 7.61, total: 160 });

    expect(component.additionalTax).toBe(0);
    expect(component.total).toBe(component.subtotal + component.additionalTax);
    expect(text()).toContain('Additional taxes');
    expect(text()).toContain('$0.00');
  });

  it('falls back to zero rather than NaN when the fee information is unusable', () => {
    withFees({ tax: 'oops', total: undefined } as never);

    expect(component.bookingTotal).toBe(0);
    expect(component.includedTax).toBe(0);
    expect(component.total).toBe(0);
    expect(text()).not.toContain('NaN');
  });

  it('explains each tax row to a screen reader in the words the design gives', () => {
    withFees({ registrationFees: 0, transactionFees: 0, tax: 7.61, total: 160 });
    const labels = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button[aria-label]')
    ).map(button => button.getAttribute('aria-label'));

    expect(labels).toContain(
      'Total taxes included in fees. Taxes already included in applicable park fees. ' +
      'This amount is already included in your total.'
    );
    expect(labels).toContain(
      'Additional taxes. Taxes added to applicable fees and charges. This amount is ' +
      'included in your total at checkout.'
    );
  });
});
