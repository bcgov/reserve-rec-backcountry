import { BookingConfirmationComponent } from './booking-confirmation.component';

describe('BookingConfirmationComponent', () => {
  const component = new BookingConfirmationComponent(
    {} as any, {} as any, {} as any, {} as any, {} as any, {} as any
  );
  const booking = {
    namedOccupant: { firstName: 'Ada', lastName: 'Lovelace' },
    reservationContext: { checkInTime: 1, checkOutTime: 2 },
    vehicleInformation: [],
    quantity: 1,
  };

  it('takes the party size from the booking party', () => {
    const item = component.formatBooking({
      ...booking,
      partyInformation: { adult: 2, youth: 1, child: 1 },
    });

    expect(item.occupants).toEqual({ totalAdult: 2, totalSenior: 0, totalYouth: 1, totalChild: 1 });
  });

  it('falls back to the booking quantity when there is no party', () => {
    expect(component.formatBooking(booking).occupants.totalAdult).toBe(1);
  });
});
