# Encryption inventory for the November 30 iOS candidate

The candidate retains the existing `com.spellful.app` classification of no **nonexempt** encryption. `ITSAppUsesNonExemptEncryption` is now explicitly `false` in Info.plist, and the upload workflow verifies this value in the signed archive. This does not remove encryption or describe messages as unencrypted.

The source comparison used build 9, commit `c7e4ea2c4fe5a1d6f15af5d98462bd6f05d9c800`. App Store Connect reports builds 1–9 with `usesNonExemptEncryption=false`. Builds 10 and 11 have an unset response; that missing response is not evidence of a new encryption implementation.

| Client helper | Implementation | Comparison with build 9 |
| --- | --- | --- |
| `src/lib/dm-crypto.ts` | ECDH P-256 and AES-GCM through `crypto.subtle`; random IVs through `crypto.getRandomValues` | Identical |
| `src/lib/dream-crypto.ts` | PBKDF2/SHA-256 and AES-GCM through `crypto.subtle` | Identical |
| `src/lib/purchase-account.ts` | SHA-256 through `crypto.subtle.digest` | Identical |

The native bridge uses Apple platform APIs; Capacitor's UUID hashing uses CommonCrypto. Existing dependency versions are unchanged. A tree-shaken browser dependency check of the auth and PDF paths inspected 331 modules, with 221 contributing output; no Noble, JOSE, OTPAuth or other custom-crypto implementation contributed rendered output. Server-only cryptography packages in the installation are not evidence that they ship in the iOS client.

**Engineering assessment:** the unchanged OS-provided encryption supports retaining the existing exemption declaration. This is source and dependency evidence, not an independent inspection of older signed IPAs or an Apple-issued classification certificate. Reassess before a future release adds encryption libraries or changes how encryption is implemented. The workflow verifies the candidate's archive value and records its exact source SHA and native web-asset hash.

Apple permits `NO` when an app and its linked libraries use only encryption exempt from documentation requirements, and identifies operating-system encryption as typically exempt. Its documentation table specifies no App Store Connect encryption documentation for encryption limited to the Apple operating system. WebKit documents its WebCrypto implementation using platform CommonCrypto.

Sources:

- https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations
- https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption/
- https://webkit.org/blog/7790/update-on-web-cryptography/
