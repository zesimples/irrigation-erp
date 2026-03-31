# Two-Factor Authentication Recovery Runbook

Date: 2026-03-26
Owner: Support / Security

## Recovery paths

### Path 1 (self-service): backup code
1. User signs in with email/password.
2. At 2FA prompt, enter one unused backup code.
3. Access granted; code is consumed.
4. User should immediately regenerate backup codes in `/settings/security`.

### Path 2 (self-service): logged-in rotation
If user still has one valid factor:
1. Open `/settings/security`.
2. Regenerate backup codes (requires current TOTP/backup code), or
3. Disable and re-enroll 2FA (requires current password + TOTP/backup code).

### Path 3 (assisted recovery): no device + no backup codes
1. Verify user identity per support policy.
2. Force password reset through standard reset flow.
3. Admin-assisted DB operation (last resort):
   - set `User.twoFactorEnabled=false`
   - clear `User.twoFactorMethod`
   - delete user rows from `UserTwoFactorSecret` and `UserTwoFactorBackupCode`
4. User signs in with new password and re-enrolls 2FA immediately.

## Security controls
- Never share backup codes over chat/email.
- Never log backup code plaintext.
- Always capture request ticket ID and operator ID.
- Escalate suspicious requests to security.

## Post-recovery checks
- User can sign in successfully.
- `GET /auth/2fa/status` reflects expected state.
- New backup codes generated and stored securely by user.
- Support ticket annotated with closure evidence.
