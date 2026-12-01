# Account security update

## Delivery status

The implementation is complete on branch `codex/account-security-hardening`.
It incorporates staging commit `235183ac9ab53ff751c4aae6e2ee593b128b0fa4`, including the latest feed, reply-sharing, and profile-frame changes.
The compiled hosting package was built from source commit `3bc28b08797c8bbdc27291b583e61f28b6ae4029`.

The user explicitly approved uploading the completed source and compiled package to the `codex/account-security-hardening` branch in `spellful777/Spellful2026`. This resolves the earlier approval-review block on that upload. Publishing to Spellful remains a separate step; no live publication is part of this branch upload.

## What members will experience

There is no routine 120-day password expiration. Existing passwords remain usable unless the application detects that a correctly supplied password is common or appears in the compromised-password list.

New passwords must contain 15–128 Unicode characters. Spaces, long passphrases, paste, and password managers are supported. The application does not require arbitrary combinations of capitals, numbers, and symbols, and does not silently truncate passwords.

New passwords are screened against a local common-password list and the Pwned Passwords range service. Only the first five hexadecimal characters of a SHA-1 lookup hash are sent to that service. The password, complete hash, email address, and member ID are not sent. SHA-1 is used only for this lookup; password storage continues to use the authentication provider's password hasher. Range requests ask for padded results. New passwords are rejected temporarily if screening is unavailable; an outage alone does not mark an existing password as compromised or prevent an otherwise valid sign-in.

When a correctly verified sign-in password is known to be compromised, the member must recover it through a code sent to their verified account email. Private application access and sensitive account changes remain restricted until recovery is complete. Knowledge of the exposed password alone cannot clear the restriction by changing the password or replacing an authenticator. Successful recovery revokes existing sessions and preserves an enrolled authenticator.

Members can enable authenticator-app verification and save single-use backup codes. Owners, administrators, and moderators must enroll and complete authenticator verification before using staff tools. The authenticator setup is not considered complete until a real code has been verified. Existing sessions and sessions obtained through another sign-in method must provide their own MFA proof where required.

Changing a password verifies the current password, revokes other sessions, and rotates the current session. Account deletion now verifies the password without creating an extra sign-in session. Security screens display provider failures rather than reporting an unsuccessful operation as complete.

## Privacy and server enforcement

- Authenticator QR codes are generated locally. Setup secrets are no longer sent to an outside QR-image service.
- Recovery OTPs use hashed storage; backup codes use encrypted storage and single-use verification.
- Account-specific attempt counters are stored in the database, so changing the client IP or restarting one application instance does not reset them. Counter identifiers are keyed hashes rather than raw email addresses.
- Database-backed role, enrollment, password-recovery status, and session MFA proof are checked on protected requests. Client state and cached session cookies cannot grant staff access.
- Password, authenticator, linked-provider token, and other sensitive authentication endpoints enforce the same recovery and MFA restrictions. The deprecated email-reset endpoint shares the current endpoint's attempt budget.
- Authentication attempts use the trusted Express client address rather than an arbitrary client-supplied forwarding header.
- State-changing requests accept exact application origins. Local browser origins require explicit development mode. Native account requests retain their authenticated cookie transport; signed Apple callbacks and notifications retain their required transport.
- Sensitive account responses are marked private and non-cacheable. The custom password endpoint forwards rotated cookies without returning a session token in its JSON response.
- Authentication error logging retains categorical events and severity while discarding provider exception, query, and message payloads.
- Push notifications use generic text if the member's privacy settings cannot be confirmed.

## Database changes

Startup migration adds `user.password_reset_required`, nullable `session.mfa_verified_at`, and the `auth_attempts` table. It also fills missing provider-required two-factor columns. The migration preserves existing enabled authenticators and does not promote an unfinished enrollment to an active factor.

These changes are additive. No member records or private content were used or changed during development tests. Database integration used a separate synthetic MariaDB database with 116 schema tables, loopback-only access, and TLS.

## Verification

| Check | Result |
| --- | --- |
| Final TypeScript check | Passed with zero diagnostics |
| Production client and server build | Passed |
| Compiled hosting package | Generated for the tested source revision |
| Security tests in the complete regression run | Passed |
| Actual application auth configuration with MySQL | 7 integration tests passed |
| Broader regression suite after staging integration | 762 passed, 10 failed, 22 skipped; one additional suite setup failure is included in the failed-file count |

The seven database integration tests exercise new-password screening, persistent account attempt limits across different client addresses, direct and application password changes with session revocation, real authenticator and backup-code verification, staff access and older-session restrictions, verified email recovery with single-use OTPs and retained MFA, and suppression of private details in provider-handled error responses and logs.

All ten broader-suite test failures were reproduced on unchanged baseline commits. Nine reproduce on `3ac1317152cb10d7191a98a8076145f61f002fde`; the additional daily-thread fixture failure reproduces on staging `235183ac9ab53ff751c4aae6e2ee593b128b0fa4`. They concern missing exported authoring helpers, a missing seed-script fixture, existing social-route test providers/accessibility, and the daily-thread fixture's missing `allow_reshares` column. They are not failures of the new security tests. The broader suite is therefore not reported as fully green.

The full application was not exercised in the live hosting environment. Delivery-email behavior, the hosting network's access to the password-range service, and native device behavior still require the normal hosted release check.

## Hosting follow-up

The pre-existing database connection and migration configuration use encrypted TLS with `rejectUnauthorized: false`. That does not verify the database server's certificate. The available hosting configuration does not establish a trusted CA bundle or certificate identity contract, so this update does not change connection behavior blindly.

The hosting follow-up is to obtain and validate the provider's CA/DNS requirements, then enable both certificate rejection and hostname verification in the connection pool and startup migration. Verification failure should fail the connection rather than silently fall back. This limitation remains open and is not represented as fixed.

## Release package

The tracked package is in `scripts/hosted-build/` and uses the existing source-fingerprint and checksum checks. Its SHA-256 is:

`0a94aedfebb9edafccb34d2a16369bde17d7c4315d38fb148fab02d68b69f9d6`

No live publication, database migration on the host, email to members, or owner-account enrollment was performed by this work.
