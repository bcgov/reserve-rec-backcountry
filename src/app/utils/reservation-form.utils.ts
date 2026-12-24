import { normalizePhone } from './phone-utils';

export interface AlternateOccupant {
  firstName: string;
  lastName: string;
  contactInfo: {
    email: string;
    mobilePhone: string;
    homePhone: string;
    streetAddress: string;
    unitNumber: string;
    city: string;
    postalCode: string;
    province: string;
    country: string;
  };
}

export interface BookingCompletionDetails {
  namedOccupant: {
    contactInfo: {
      streetAddress: string;
      city: string;
      postalCode: string;
      province: string;
      country: string;
    };
  };
  vehicleInformation: {
    licensePlate: string;
    licensePlateRegistrationRegion: string;
  }[];
  equipmentInformation: string;
  smsOptIn: boolean;
  partyInformation: { adult: number; senior: number; youth: number; child: number };
  nonResidents: { adult: number; youth: number; child: number };
  alternateOccupant: AlternateOccupant | null;
}

// Identity fields (firstName, lastName, email, mobilePhone) are resolved
// server-side from the authenticated Cognito sub — the FE must not send
// them or the booking can be made to carry another user's identity
// (Ref #480). Address fields stay client-provided since Cognito does not
// reliably carry them for BCSC users.
export function getBookingCompletionDetails(formValue: any): BookingCompletionDetails {
  const addressInfo = formValue?.addressInfo || {};
  const equipmentInfo = formValue?.equipmentInfo || {};
  const licensePlate = (equipmentInfo.licensePlate || '').trim();
  const registeredProvince = (equipmentInfo.registeredProvince || '').trim();
  const occupants = formValue?.occupants || {};
  const nonResidents = formValue?.hasNonResidents === true ? formValue?.nonResidents || {} : {};
  const alternate = formValue?.alternateOccupant || {};
  const trim = (value: unknown) => String(value ?? '').trim();

  return {
    namedOccupant: {
      contactInfo: {
        streetAddress: addressInfo.streetAddress || '',
        city: addressInfo.city || '',
        postalCode: addressInfo.postalCode || '',
        province: addressInfo.province || '',
        country: addressInfo.country || ''
      }
    },
    vehicleInformation: licensePlate || registeredProvince
      ? [{ licensePlate, licensePlateRegistrationRegion: registeredProvince }]
      : [],
    equipmentInformation: formValue?.equipmentDetails || formValue?.additionalEquipment || '',
    smsOptIn: Boolean(formValue?.smsOptIn),
    partyInformation: {
      adult: Number(occupants.totalAdult) || 0,
      senior: Number(occupants.totalSenior) || 0,
      youth: Number(occupants.totalYouth) || 0,
      child: Number(occupants.totalChild) || 0
    },
    nonResidents: {
      adult: Number(nonResidents.adult) || 0,
      youth: Number(nonResidents.youth) || 0,
      child: Number(nonResidents.child) || 0
    },
    // The account holder stays namedOccupant; this only records who will use the booking.
    alternateOccupant: formValue?.userIsPrimaryOccupant === false
      ? {
        firstName: trim(alternate.firstName),
        lastName: trim(alternate.lastName),
        contactInfo: {
          email: trim(alternate.email),
          mobilePhone: normalizePhone(alternate.mobilePhone) ?? '',
          homePhone: normalizePhone(alternate.homePhone) ?? '',
          streetAddress: trim(alternate.streetAddress),
          unitNumber: trim(alternate.unitNumber),
          city: trim(alternate.city),
          postalCode: trim(alternate.postalCode),
          province: trim(alternate.province),
          country: trim(alternate.country)
        }
      }
      : null
  };
}
