# Inbox and group fixtures

Use a fresh synthetic database for each project and scenario. Create the actor files using the shared harness instructions. Preserve browser key storage when preparing signed-in states for the encrypted-message cases. Use the app’s own setup and linking flow, export IndexedDB with storage state if applicable and keep the test states outside the repository. No production sessions, real recipients, external delivery or personal content.

Set the following environment variables in addition to the shared runner settings. Each name starts with PEER_. Actor variables hold synthetic member IDs. Chat, group and message variables hold positive decimal row IDs. Use the same IDs in independently seeded projects.

| Scenario | Variables | Required starting state |
| --- | --- | --- |
| T05 | PEER_T05_A, PEER_T05_B | A, B and C are unrelated. C can create and invite. A and B have no invites. |
| T06 | PEER_T06_A, PEER_T06_AB | A accepts group invites. C can create and invite. A and B have an accepted 1:1 chat with a single private draft owned by A. A and C have no blocks. Only A and C need browser states. |
| T07 | PEER_T07_AC, PEER_T07_LEGACY | A and C have a visible established chat with at most ten messages and no active draft. Seed A’s legacy trash as a valid synthetic encrypted draft moved to Trash with unknown prior status. No other trash. C allows direct contact and has no background sessions. |
| T08 | PEER_T08_A, PEER_T08_B | A and B are public, discoverable and initially unrelated, with no existing DM. B accepts Coven invitations. B and C share a group only. Enable public card sharing and keep all five audiences available. |
| T09 | PEER_T09_AC, PEER_T09_AB | Both chats appear on A’s first page and have at least one prior accepted message. C has alerts on and no open thread. All three devices have valid keys. Only A and C need browser states. |
| T13 | PEER_T13_AC | Start with an established A/C thread with fewer than ten messages, two working account keys and no other activity. Both layouts have working SSE and reconnect. |
| T21 | PEER_T21_AB, PEER_T21_CB, PEER_T21_B, PEER_T21_OLD | A and B share a chat with more than 50 unread incoming messages from A and no prior shared receipt. OLD is an early visible message in that chat. C has a separate pending request to B. Only A and B need browser states. |
| T24 | PEER_T24_GROUP, PEER_T24_B_LINKED, PEER_T24_C_LINKED | A, B and C share one group with the message “Group fixture history”. A has zero visible direct chats, B has 50 and C has 100, all unarchived. The linked chats are visible on page one and each includes one decryptable “Linked device fixture” message. Save linked account state before creating the independent contexts. |

The browser tests check application badges and API delivery results. Use an isolated fake push sink to count actual fan-out on T07, T09 and T21, and verify that switching signed-in accounts revokes the original device subscription. No service worker runs under this harness. T24 verifies previously linked history and stream fallback. Also run first-time device linking, missing setup, real phone backgrounding and stale push revocation on separate test devices. Do not retain browser traces, message payloads, session credentials or recovery material.

## Block and report cases

- T10 needs A, B and C. Set PEER_T10_A and PEER_T10_B to their IDs, PEER_T10_AC to an accepted A/C chat, PEER_T10_BA to B’s sole pending request to A, and PEER_T10_GROUP to a shared group with one ordinary B message reading “Group safety fixture”. A has no other requests or open reader sessions. B has a visible public post matching “FixtureT10B” and a reply. Both must start unblocked. The shared tab test uses BroadcastChannel.
- T11a and T11b each need A and STAFF state, and a sender B. Set PEER_T11A_BA, PEER_T11A_MESSAGE and PEER_T11A_B_HANDLE to B’s accepted chat with A, the ID of an incoming ordinary encrypted message, and B’s handle without @. For T11b set PEER_T11B_BA, PEER_T11B_MESSAGE and PEER_T11B_B_HANDLE for a separate pending request using the same field meanings. Use no other requests or prior reports on these items. Staff must be able to access the pending DM queue.
- All participating accounts in this file must have accepted the current platform terms, with access to messaging and no moderation restrictions. Keep the state directories’ suffixes lowercase for T11a and T11b.
