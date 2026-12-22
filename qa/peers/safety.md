# Safety scenarios and seed contract

Use the [runner instructions](../../docs/peer-release-evidence.md) for each case. Session paths use the case-sensitive scenario suffix. Environment keys use uppercase. Supply credentials only through a private test secret manager. Use throwaway members in a separate database with all external delivery disabled.

| Case | Sessions and environment | Seed and assertions |
| --- | --- | --- |
| T11c | A, STAFF. `PEER_T11C_B` is the synthetic member ID. `PEER_T11C_POST`, `PEER_T11C_REPLY`, `PEER_T11C_ENTRY` and `PEER_T11C_MESSAGE` are positive integer row IDs. | Begin with an empty queue. B has a public profile, a visible post and reply, an approved guestbook entry on C’s public profile and an ordinary group message visible to A after joining. Enable C’s public guestbook. STAFF is a platform admin. Five first submissions return 201. Repeating profile, post and reply returns 409. Repeating guestbook and group returns 200. Verify five unique pending cases and B as author. |
| T11d | A. `PEER_T11D_GROUP` is a positive group ID. | A has active membership, current rules acceptance and one received group message in visible history. The first report receives a simulated 503. Check that the editor retains the notes and retry confirms receipt. Check one new pending group report in the isolated database. |
| T12 | STAFF, C, B. `PEER_T12_OLD`, `PEER_T12_WARN`, `PEER_T12_RESTRICT` and `PEER_T12_GROUP` are positive row IDs. | Create 101 pending community reports, including OLD at age 23 hours with no owner or response. Other reports are recent and low risk. Allow the alert worker to run. STAFF is a platform admin. C has group privileges only. Create two separate pending message reports against B. B has accepted the rules, has no active restriction and can send in GROUP. Verify page two, C’s 403, claim, first action, warning, restriction and lifting. Only the restricted send should fail. |
| T18 | A, B. No additional variables. | A is newly verified. B predates the current agreement. Both lack the current rules receipt and can browse. Posting, replying, setting an avatar, creating a Circle or group and sending a DM must return 428 before the contribution handler. Decline leaves both accounts unaccepted. A accepts explicitly. Verify a single current-version receipt, unchanged marketing preference and no auto-replayed publication. |
| T19 | A. `PEER_T19_PASSWORD` is the disposable member’s current password. | Start active with no pending deletion. Keep server and browser clocks within two minutes. Use a password-enabled fixture. The test checks signed-out redirection, invalid reauthentication, a 30-day deadline and cancellation. The [purge rehearsal](../../docs/peer-db-proof.md) provides separate day 29 and day 31 evidence. |
| T20 | A, C, STAFF. `PEER_T20_POST` is A’s positive public post ID. | Seed A and C as verified ordinary members with current terms, no QA flags, no admin roles and no deletion requests. A’s `peer_verified_at` is within seven days. C can reply. A starts without a browser analytics choice or prior connection. STAFF has metrics access. Seed the single suppressed cell below. The dashboard hides nine, shows ten after C’s first reply and remains at ten after a second. Test rejection of extra fields, revocation and denial of member access to staff aggregates. |

For T20, start with empty measurement tables. Execute the following once in that disposable fixture before launching the browser. Bind the parameter to synthetic A using the fixture driver. The aggregate is keyed to the UTC verification day. Keep unrelated activity out of this fixture.

```sql
INSERT INTO peer_funnel_daily
    (day_utc,schema_version,event_name,surface,bucket,total)
SELECT DATE(peer_verified_at),1,'peer_reciprocated','community','none',9
FROM user WHERE id = ? AND peer_verified_at IS NOT NULL;
```

After T12, exercise a separate unresolved case at 12, 20 and 24 hours using synthetic creation times. Verify increasing `alert_hours`, a single transition per threshold, no first response on claim or transfer and no second response event on closing an answered case. Review the warning receipt, staff scope and escalation destination manually. Re-run T20 with opt-out and expiry, a system welcome, a draft and a declined request. Confirm none creates a connection. The browser suite does not advance the server clock or inspect the external moderation inbox.
