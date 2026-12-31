import { CommonModule } from '@angular/common';
import { Component, Input } from '@angular/core';
import { TooltipModule } from 'ngx-bootstrap/tooltip';
import { CartItem } from '../../../services/cart.service';

@Component({
  selector: 'app-order-summary',
  standalone: true,
  imports: [CommonModule, TooltipModule],
  templateUrl: './order-summary.component.html',
  styleUrl: './order-summary.component.scss',
})
export class OrderSummaryComponent {
  @Input() cartItem: CartItem | null = null;
  @Input() orderNumber: string | null = null;

  readonly includedTaxTooltip =
    'Taxes already included in applicable park fees. This amount is already included in your total.';
  readonly additionalTaxTooltip =
    'Taxes added to applicable fees and charges. This amount is included in your total at checkout.';

  // feeInformation carries no tax charged on top of the fees, so this stays zero until
  // feePolicy supplies one (services/cart.service.ts:235).
  readonly additionalTax = 0;

  get bookingTotal(): number {
    return this.feeAmount('total');
  }

  // Already inside the booking total: shown so the tax portion of the fees is visible,
  // never added to it again.
  get includedTax(): number {
    return this.feeAmount('tax');
  }

  get subtotal(): number {
    return this.bookingTotal;
  }

  get total(): number {
    return this.subtotal + this.additionalTax;
  }

  private feeAmount(key: 'tax' | 'total'): number {
    const amount = Number(this.cartItem?.feeInformation?.[key] ?? 0);
    return Number.isFinite(amount) ? Math.max(amount, 0) : 0;
  }
}
