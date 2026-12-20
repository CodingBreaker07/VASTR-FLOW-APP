export interface BiometricThumbResult {
  verified: boolean;
  verifiedAt: string;
  credentialId: string;
  method: 'MOBILE_FINGERPRINT';
}

function bufferToShortHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < Math.min(bytes.length, 6); i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex.toUpperCase();
}

export async function isPlatformBiometricAvailable(): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !window.PublicKeyCredential ||
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
    ) {
      return false;
    }
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/**
 * Triggers the mobile device's built-in fingerprint / biometric prompt via WebAuthn.
 * Browsers cannot extract raw fingerprint image pixels for security, so this records
 * a cryptographic biometric verification stamp with timestamp and credential reference.
 */
export async function verifyMobileFingerprint(
  borrowerLabel: string
): Promise<BiometricThumbResult> {
  if (typeof window === 'undefined' || !navigator.credentials || !window.PublicKeyCredential) {
    throw new Error(
      'Mobile fingerprint sensor is not supported on this browser. You can upload an ink thumb photo or skip this optional step.'
    );
  }

  const available = await isPlatformBiometricAvailable();
  if (!available) {
    throw new Error(
      'No fingerprint / biometric lock detected on this device. You can use the optional ink thumb photo or touch pad instead.'
    );
  }

  const challenge = new Uint8Array(32);
  crypto.getRandomValues(challenge);

  const userId = new Uint8Array(16);
  crypto.getRandomValues(userId);

  const safeName = borrowerLabel.trim() || 'Girvi Borrower';

  try {
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'Girvi Verification',
        },
        user: {
          id: userId,
          name: `${safeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
          displayName: safeName,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'discouraged',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential) {
      throw new Error('Fingerprint verification was cancelled.');
    }

    return {
      verified: true,
      verifiedAt: new Date().toISOString(),
      credentialId: `FP-${bufferToShortHex(credential.rawId)}`,
      method: 'MOBILE_FINGERPRINT',
    };
  } catch (err) {
    if (err instanceof Error) {
      if (err.name === 'NotAllowedError') {
        throw new Error(
          'Fingerprint prompt cancelled or blocked by browser permissions. Try again or use optional ink thumb / touch pad.'
        );
      }
      if (err.name === 'SecurityError') {
        throw new Error(
          'Fingerprint verification requires a secure top-level HTTPS tab. You can use the optional ink thumb photo or touch pad instead.'
        );
      }
      throw new Error(err.message || 'Unable to verify fingerprint.');
    }
    throw new Error('Unable to verify fingerprint.');
  }
}
