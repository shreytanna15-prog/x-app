import * as Crypto from 'expo-crypto';
import { getLocales } from 'expo-localization';
import {
  isSupportedCountry,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js';

const E164_PATTERN = /^\+[1-9]\d{6,14}$/;

function getFallbackCountry() {
  const regionCode = getLocales()[0]?.regionCode?.toUpperCase();

  if (regionCode && isSupportedCountry(regionCode as CountryCode)) {
    return regionCode as CountryCode;
  }

  // Default to India when the device has no usable region (common in emulators).
  return 'IN' as CountryCode;
}

function normalizeE164Digits(value: string) {
  const digitsOnly = value.replace(/[^\d+]/g, '');

  if (!digitsOnly.startsWith('+')) {
    return null;
  }

  const normalized = `+${digitsOnly.slice(1).replace(/\D/g, '')}`;

  if (!E164_PATTERN.test(normalized)) {
    return null;
  }

  return normalized;
}

export function normalizePhoneNumber(value: string, country = getFallbackCountry()) {
  const trimmed = value.trim();

  if (!trimmed) {
    return null;
  }

  const parsed = trimmed.startsWith('+')
    ? parsePhoneNumberFromString(trimmed)
    : country
      ? parsePhoneNumberFromString(trimmed, country)
      : parsePhoneNumberFromString(trimmed);

  if (parsed?.isValid()) {
    return parsed.number;
  }

  if (parsed && parsed.number && E164_PATTERN.test(parsed.number)) {
    return parsed.number;
  }

  return normalizeE164Digits(trimmed);
}

export function getPhoneLast4(value: string) {
  return value.replace(/\D/g, '').slice(-4);
}

export async function hashPhoneNumber(value: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value);
}
