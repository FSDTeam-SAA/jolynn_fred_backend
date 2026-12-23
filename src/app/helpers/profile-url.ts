import type { Model, Types } from 'mongoose';
import { isReservedUsername } from './username';

export const PUBLIC_SLUG_REGEX = /^[a-z0-9][a-z0-9_-]{0,98}[a-z0-9]$/;

export const createBusinessSlug = (businessName?: string) =>
  businessName
    ? businessName
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80)
        .replace(/-+$/g, '')
    : '';

export async function resolveUniqueBusinessSlug(
  userModel: Pick<Model<any>, 'exists'> | undefined,
  businessName?: string,
  excludeUserId?: Types.ObjectId | string,
): Promise<string> {
  let base = createBusinessSlug(businessName) || 'business';
  if (base.length < 2 || isReservedUsername(base)) {
    base = `${base}-business`.slice(0, 80).replace(/-+$/g, '');
  }

  if (typeof userModel?.exists !== 'function') {
    return base;
  }

  let attempt = 1;
  while (attempt <= 50) {
    const candidate = attempt === 1 ? base : `${base}-${attempt}`;
    const conflict = await userModel.exists({
      ...(excludeUserId ? { _id: { $ne: excludeUserId } } : {}),
      'businessProfile.businessSlug': candidate,
    });
    if (!conflict) {
      return candidate;
    }
    attempt += 1;
  }

  return `${base}-${Date.now().toString(36)}`;
}

export const buildPublicProfileUrl = (username?: string) =>
  username ? `/${encodeURIComponent(username)}` : null;

export const createServiceSlug = (title: string) =>
  title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export const buildPublicServiceProfileUrl = (
  username?: string,
  serviceTitle?: string,
) => {
  const profileUrl = buildPublicProfileUrl(username);
  const serviceSlug = serviceTitle ? createServiceSlug(serviceTitle) : '';

  return profileUrl && serviceSlug
    ? `${profileUrl}?service=${encodeURIComponent(serviceSlug)}`
    : profileUrl;
};

export const buildLegacyProfileUrl = (
  businessOwnerId: string,
  serviceId?: string,
) => {
  const path = `/services/businesses/${businessOwnerId}`;
  return serviceId
    ? `${path}?serviceId=${encodeURIComponent(serviceId)}`
    : path;
};
