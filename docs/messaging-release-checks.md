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
