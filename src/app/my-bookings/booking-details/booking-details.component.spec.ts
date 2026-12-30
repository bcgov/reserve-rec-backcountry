import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DateTime } from 'luxon';
import { of } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { BookingDetailsComponent } from './booking-details.component';

describe('BookingDetailsComponent', () => {
  const component = new BookingDetailsComponent(null as any, null as any, null as any, null as any);

  // Only a paid payment gets the "Total paid" card; older transactions use transactionStatus.
  it('isPaid only for paid payments', () => {
    const cases: [any, boolean][] = [
      [{ status: 'paid' }, true],
      [{ transactionStatus: 'paid' }, true],
      [{ status: 'failed' }, false],
      [{ status: 'refunded' }, false],
      [null, false],
    ];
    for (const [payment, expected] of cases) {
      component.payment = payment;
      expect(component.isPaid()).withContext(JSON.stringify(payment)).toBe(expected);
    }
  });

  // My bookings lists both kinds, so the wording follows the booking's own type.
  for (const [activityType, name, sentence, labels] of [
    ['backcountryCamp', 'Backcountry permit', 'your backcountry permit before', ['Permit type', 'Permits']],
    ['dayuse', 'Day-use pass', 'your day-use pass before', ['Pass type', 'Passes']],
  ] as [string, string, string, string[]][]) {
    it(`calls a ${activityType} booking a ${name}`, async () => {
      const date = DateTime.now().setZone('America/Vancouver').plus({ days: 1 }).toISODate();
      const data = {
        bookingId: 'b1', status: 'confirmed', activityType, startDate: date, endDate: date,
        qrCode: { dataUrl: 'data:image/png;base64,AAAA' },
      };
      TestBed.configureTestingModule({
        imports: [BookingDetailsComponent],
        providers: [
          provideRouter([]),
          { provide: ApiService, useValue: { get: () => of({ data }) } },
          { provide: AuthService, useValue: { getCurrentUser: () => null } },
        ],
      });
      const fixture = TestBed.createComponent(BookingDetailsComponent);
      await fixture.componentInstance.ngOnInit();
      fixture.detectChanges();

      const el = fixture.nativeElement as HTMLElement;
      expect(el.querySelector('.card-qr-code img')?.getAttribute('alt')).toBe(`${name} QR code`);
      expect(el.querySelector('.card-qr-code')?.textContent).toContain(sentence);
      const shown = Array.from(el.querySelectorAll('p')).map(p => p.textContent?.trim());
      for (const label of labels) expect(shown).toContain(label);
    });
  }
});
