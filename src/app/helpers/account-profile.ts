import { type UserRole, type UserStatus } from '../constants/auth.constants';
import {
  BusinessProfile,
  PersonalProfile,
  User,
  UserDocument,
} from '../module/user/entities/user.entity';

type UserLike = User | UserDocument;

export const businessOwnerMembershipFilter: Record<string, unknown> = {
  $or: [{ roles: 'businessOwner' }, { role: 'businessOwner' }],
};

export const activeBusinessOwnerFilter: Record<string, unknown> = {
  $and: [
    businessOwnerMembershipFilter,
    {
      $or: [
        { 'businessProfile.status': 'active' },
        { 'businessProfile.status': { $exists: false }, status: 'active' },
        { 'businessProfile.status': null, status: 'active' },
        { businessProfile: { $exists: false }, status: 'active' },
      ],
    },
  ],
};

export function getAvailableRoles(user: UserLike): UserRole[] {
  const roles = [...(user.roles ?? []), user.role];
  return [...new Set(roles.filter(Boolean))];
}

export function hasProfileRole(user: UserLike, role: UserRole): boolean {
  return getAvailableRoles(user).includes(role);
}

export function getDefaultRole(user: UserLike): UserRole {
  const availableRoles = getAvailableRoles(user);
  const preferredRole = user.defaultRole ?? user.role;
  return availableRoles.includes(preferredRole)
    ? preferredRole
    : (availableRoles[0] ?? 'user');
}

export function getAccountStatus(user: UserLike): UserStatus {
  return user.accountStatus ?? user.status ?? 'active';
}

export function getPersonalProfile(user: UserLike): PersonalProfile {
  const legacy: PersonalProfile = {
    firstName: user.firstName,
    lastName: user.lastName,
    gender: user.gender,
    phoneNumber: user.phoneNumber,
    country: user.country,
    city: user.city,
    state: user.state,
    address: user.address,
    postcode: user.postcode,
    profilePicture: user.profilePicture,
    backgroundImage: user.backgroundImage,
    dateOfBirth: user.dateOfBirth,
    bio: user.bio,
    tag: user.tag,
  };

  if (!user.userProfile) {
    return legacy;
  }

  const profile = toPlainProfile(user.userProfile);
  return {
    ...legacy,
    ...Object.fromEntries(
      Object.entries(profile).filter(([, value]) => value !== undefined),
    ),
  };
}

export function getBusinessProfile(user: UserLike): BusinessProfile {
  const legacyOwnerName = [user.firstName, user.lastName]
    .filter(Boolean)
    .join(' ');
  const legacy: BusinessProfile = {
    businessName: user.businessName,
    ownerName: legacyOwnerName || undefined,
    businessEmail: user.businessEmail,
    businessWebsiteUrl: user.businessWebsiteUrl,
    serviceArea: user.serviceArea,
    category: user.category,
    requestedCategory: user.requestedCategory,
    serviceCategoryId: user.serviceCategoryId,
    phoneNumber: user.phoneNumber,
    country: user.country,
    city: user.city,
    state: user.state,
    address: user.address,
    postcode: user.postcode,
    profilePicture: user.profilePicture,
    backgroundImage: user.backgroundImage,
    bio: user.bio,
    status: user.status,
    isReported: user.isReported,
    stripeAccountId: user.stripeAccountId,
  };

  if (!user.businessProfile) {
    return legacy;
  }

  const profile = toPlainProfile(user.businessProfile);
  return {
    ...Object.fromEntries(
      Object.entries(legacy).filter(([, value]) => value !== undefined),
    ),
    ...Object.fromEntries(
      Object.entries(profile).filter(([, value]) => value !== undefined),
    ),
  };
}

export function toPlainProfile<T extends PersonalProfile | BusinessProfile>(
  profile: T,
): T {
  const mongooseProfile = profile as T & { toObject?: () => T };
  return typeof mongooseProfile.toObject === 'function'
    ? mongooseProfile.toObject()
    : ({ ...profile } as T);
}
