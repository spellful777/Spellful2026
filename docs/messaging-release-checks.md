# Spellful messaging release checks

Use two private test members, a second browser or phone and a test moderator. All conversations, group names and reports should use synthetic content. Run the deletion check on a disposable database. Never log recovery codes, device keys or message bodies.

## Rollout

Deploy the API and web bundle together to staging. The startup migration adds private message hides, personal and shared read state, group history boundaries, session-bound push registrations and reversible messaging restrictions. Check for startup migration errors and verify the new columns and indexes on a database restored from the previous version. Run startup twice. Existing subscriptions have no new session until a signed-in browser confirms them. Old clients cannot replace registered keys or restore trash directly to sent.

Where Account and Messages disagree, the more restrictive choice applies. An older “everyone” account choice keeps the previous first-contact request behavior. A member can explicitly opt in to unrestricted direct delivery. Restriction enforcement starts with new moderator decisions.

Keep the registration guard and draft restore guard in place during rollback. Reverting to the old key or status endpoints would reintroduce the original risks. Preserve existing public keys and never infer the original state of legacy trash. Keep additive columns until both versions have been retired.

## Acceptance checks

| Audit | Exercise | Expected result |
| --- | --- | --- |
| 01 | Save, trash, restore and reopen a draft. Retry Send after interrupting the response. | Restoration stays private. One explicit send creates one delivered copy. |
| 02 | Reject a block or unblock, then complete it and refresh. | Failed actions retain their prior state. Successful changes persist. |
| 03 | Report an incoming message and a request. Fail one submission. | A failed submission keeps the notes. Confirmed reports appear once for staff. |
| 04 | Warn, restrict and lift using a moderator. Pause DMs, groups and sharing separately. | Warnings appear in Activity. Restrictions and owner switches apply to existing chats. Only the owner can browse thread metadata. |
| 05 | Choose each audience in Account and Messages. Use a Coven member and a stranger. | Both pages agree. New chats, replies, shares and saved drafts respect the selected audience. |
| 06 | Block during a pending request or open chat. Try acceptance, reactions and refresh. | Neither content nor activity crosses the block. |
| 07 | Disable receipts, typing and presence. Reconnect the other member. | Read state stays personal. No hidden activity appears after reconnect. |
| 08 | Mute, disable message alerts and disable previews in turn. | No push for muted or disabled alerts. Hidden previews have no conversation details. |
| 09 | Delay a send in chat A, open B and type. | A receives a single message. B keeps its draft and shows no copy. |
| 10 | Go Back, background the phone, read a draft and open a historical link. | Only viewing the latest visible thread advances its read position. |
| 11 | Create a draft, pending request and declined request. | No draft badge, one pending request and no declined badge. |
| 12 | Hide a message, edit another, delete for everyone, then reconnect. | Hidden messages stay hidden for that member. Edits and removals reach both views. |
| 13 | Save the encrypted backup and store the code separately. Link a second device. | Both devices can read history. Incorrect codes and different accounts fail without replacing a key. |
| 14 | Sign in on the recipient’s device without opening Messages. | First contact works after setup. A missing key is explained before sending. |
| 15 | Create a group and try inviting someone who opts out or blocks the inviter. | Membership starts only after consent. Group privacy and history boundaries are clear. |
| 16 | Switch accounts in one browser. Purge an expired test account. | Old session alerts stop. Shared DM threads are removed on purge. Unrelated threads and applicable restrictions survive. |
| 17 | Refresh 50 and 100 encrypted chats with the event stream connected and disconnected. | Preview keys arrive with each page. No per-chat key fetch loop or stacked timers. Record API calls and rate limiting. |
| 18 | Open a profile message link, bell, Activity and group alert. | Each opens the intended destination or reports an unavailable message. |
| 19 | Pin an old chat, page through drafts and use keyboard or VoiceOver on actions. | Pinned chats sort first, folders stay selected and actions are reachable. |
| 20 | Open a group, leave, return and compare desktop with mobile. | Group badges clear to the last visible message. Leaving ends access and removes unread counts. |

A lost key cannot be reconstructed from the server. Link a device before clearing the original browser. An encrypted backup is usable only with its separate code. Group content, system notices and shared cards remain readable by the service.

## Device setup, message history and Notes

The web client reads its registration with an authenticated `GET /api/keys?self=<account-id>`. Only a verified response with both `publicKey` and `keyVersion` null permits initial registration. A version with no usable public key requires explicit recovery. `POST /api/keys` still accepts an initial public key and never replaces it implicitly. A confirmed reset adds `reset: true` and the observed `expectedKeyVersion`. The version is derived from the existing registration. There is no key table migration.

New clients include `senderPublicKey` and `recipientPublicKey` on encrypted sends, draft saves, draft delivery and edits. Both are public JWK strings. The write transaction checks them against the directory and rejects stale assertions with HTTP 409. Older clients that omit both assertions are supported. A reset changes the account key across devices and may make earlier messages unreadable for both participants. Prefer linking with a backup. Never rotate a real member's key during QA.

The inbox upgrade adds `messaging_notes` with a cascading user primary key, 60-character note and indexed expiration in epoch milliseconds. Authenticated `GET /api/messaging/notes` returns the viewer and up to 50 eligible Coven friends, with optional unexpired notes and permission-aware presence. `PUT` accepts the session user's ID and text, or null text for removal. The server sets a 24-hour lifetime and checks expiration on every read. Hourly cleanup removes expired rows. Notes are readable by the service. A local unread reminder only affects that device and never rewinds another member's receipts.

| Test account | Steps | Expected result |
| --- | --- | --- |
| New | Sign in with no storage or registration. Open Messages. Choose Moon check-in, select a permitted peer and send. Reload and exchange another DM. | One public registration, editable draft, one delivered copy per send and readable replies after reload. |
| Grandfathered | Use an existing member with no registration and a mix of valid historical text, system notices and unreadable rows. Open a deep link before key setup completes. | Inbox opens immediately, setup runs silently, valid rows remain readable, only inaccessible rows say “Earlier message unavailable on this device”. New messages work. |
| Second device | Use a separate browser. Confirm browsing works, retry, then link using Messages → Settings → Back up messaging key on the original. Test cancel and confirmed reset separately on a disposable account. | Retry checks session and registration. Linking restores readable history. Cancel leaves the key unchanged. A confirmed reset permits fresh sends, prompts other devices to relink and rejects stale sends. |
| Friend notes | Publish, update, reply and remove a note. Test block, hidden presence and expiry with two accounts. | Only eligible friends see active notes. Reply opens the right DM without sending. Removal and expiry hide the text. |
| Inbox actions | Test 320px, 390px and desktop. Delay and reject an archive or send, type a new draft and retry. | One centered column with accessible Back and Settings actions. No duplicate send or lost newer draft. Failed changes roll back. |
