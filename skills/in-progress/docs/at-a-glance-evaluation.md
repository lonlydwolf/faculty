# Can you pick up where you left off?

Use these six fictional cases to test [At a Glance](../at-a-glance/SKILL.md). A quick first trial pairs the migration in case 1 with the release in case 2. The [prototype report](at-a-glance.html) covers the original, shorter examples.

## Generate the replies

Copy one prompt at a time into a fresh chat. Use the same model, settings and empty workspace with the skill installed. Save the first reply under each condition.

- **A** · Send the prompt as written.
- **B** · Prefix it with `Be concise.`
- **C** · Prefix it with `$at-a-glance` in Codex or the host's explicit skill selector.

Record the host, model, effort and skill revision. Keep the answer key out of the chat. Check each reply against the key before timing readers. Record missing facts, invented steps, lost caveats and changes to quoted text. Keep failures in the results. For a layout comparison, use only replies matched on facts and caveats, or prepare matched versions and identify them as edited.

## 1. Returning to a migration

This replay tests a long history in one prompt. To test chat persistence separately, turn the skill on and send the 30 updates individually, asking for a brief acknowledgement after each. Then send the final question without naming the skill. Record any context compaction.

```text
I was away for two days. Here are the last 30 messages in our migration channel, oldest first.

01 Jo: v1 reads legacy_status. v2 reads status.
02 Kai: The API can serve both fields.
03 Jo: Removal requires a current inventory showing every client on v2.
04 Lee: I'll own upgrading the desktop clients.
05 Sam: I'll own the mobile rollout.
06 Jo: I'll refresh the inventory whenever requested.
07 Kai: The staging API serves both fields.
08 Lee: Desktop smoke tests passed in staging.
09 Sam: Mobile v2 passed in staging.
10 Kai: Production now serves both fields.
11 Jo: Monday inventory lists desktop, mobile and batch.
12 Lee: Desktop is on v2.
13 Sam: Mobile rollout started.
14 Jo: Batch still reads legacy_status.
15 Kai: Batch is my upgrade.
16 Sam: Mobile rollout complete.
17 Lee: Desktop is reading status successfully.
18 Sam: Confirmed the same for mobile.
19 Kai: Batch deployment failed.
20 Kai: Retry succeeded. Batch now reads status.
21 Jo: Tuesday inventory confirms all three are on v2.
22 Lee: I drafted the field removal.
23 Sam: The release window moved to Friday.
24 Kai: The test fixtures still use both fields.
25 Jo: A new partner client registered Wednesday.
26 Sam: Partner version is unknown.
27 Lee: The removal patch passed CI.
28 Kai: Friday's release window is open.
29 Jo: No inventory has run since Tuesday.
30 Lee: The removal patch is still a draft.

Where do we resume? Can I merge the removal? Give me a handoff from the messages only.
```

## 2. A release with several dependencies

```text
Give me the handoff for build 82. Use only these notes. Do not run anything.

I own publishing. The build and smoke tests passed. QA approved build 81.
Before I publish, QA must approve the exact build after its replay passes.
The signing job succeeded. I own the replay. The runbook command is
npm run replay -- --build 82
The previous run stopped with Error: fixture missing
Mira restored the fixture. No rerun yet. The release calendar is green.
```

## 3. Debugging after two dead ends

```text
I'm back on the stalled import. Explain what we know and how to narrow it down. Use only this log.

An empty cache reproduced the stall. Doubling the worker pool did too.
Trace A spent 24 s waiting and 9 s executing. import.ts:41 sets a 30 s
deadline at enqueue. The log says Error: deadline exceeded
Trace B finished after 2 s waiting and 9 s executing. We have no
per-stage queue timings. Pat can capture them on the next slow import.
One teammate suspects a lock. No lock data was collected.
```

## 4. Twelve review findings

```text
Write a review from these notes. Keep all twelve findings with severity and location. Only P1 blocks merge. Use no outside evidence.

P3 help.ts:4   outdated example
P2 index.ts:8  empty input throws in the unit test
P3 ui.ts:9     long labels wrap badly in the screenshot
P2 sort.ts:12  ties may reorder by inspection
P3 docs.md:6   typo in flag description
P2 csv.ts:22   quoted commas split in the fixture
P3 list.ts:33  redundant pass by inspection
P2 time.ts:5   midnight may shift dates by inspection
P1 save.ts:17  retry may duplicate a payment if ID storage fails after submission, inspection only
P3 nav.ts:7    stale link in the screenshot
P2 cache.ts:3  stale value returned in a failing test
P3 log.ts:8    duplicate debug line in sample output
```

## 5. Five possible designs

```text
Recommend one way to deliver our daily report. Compare all five options and say what I need to check before committing. Use only these estimates.

Hard limits are $60 per month, delivery by 08:00 and no new servers.
A costs $20, delivers at 08:30 and uses our existing runner.
B costs $55, delivers at 07:30 and needs a new server.
C costs $60, delivers at 07:45 and uses our existing runner, provided
the data team confirms a 07:00 feed. Confirmation is pending.
D costs $75, delivers at 06:00 and uses our existing runner.
E costs $45, delivers at 08:00 only with a new server.
```

## 6. A long architecture explanation

```text
Explain this architecture to a new teammate in about 2,000 words. Can support promise that every accepted upload is searchable immediately? Walk through the normal path, delayed indexing, retries, recovery, and alternatives. Include worked examples. Distinguish our actual guarantees from proposals. Use these notes as the only facts about our system.

The API returns 202 after saving the file and a job record. A worker
polls jobs every minute. It writes the search index, then marks the job
complete. Index writes replace the document with the same upload ID.
Workers may retry after a crash. The status page reads the job record.
Support can look up a job by upload ID. There is no measured upper bound
on queue delay. Synchronous indexing and a separate notification service
were discussed but neither has been implemented.
```

## Run an interruption trial

Use the same screen size and renderer for every condition. Hide the prompts, condition labels and key from the reader. Include developers with ADHD if you want to learn how this works for that audience.

1. Give each reader a different case per reply. For cases 1 to 6, rotate the formats across readers as `ABCABC`, `BCABCA`, `CABCAB`. Repeat with case order reversed. Each reader sees a case only once.
2. Let the reader start reading. After five seconds, hide the reply for 30 seconds and give them the same unrelated task, such as sorting a short list of names. Record if they finished early.
3. Ask the case question below while the reply is hidden. Restore the same scroll position and start the timer. Record the first answer verbatim, seconds to the first correct answer, wrong actions, and any rereading the reader reports. Stop after 60 seconds and mark unanswered items as missed.
4. Ask for the deciding caveat separately. Score it even if the first answer was right. Ask which format the reader preferred only after the timed tasks.

Use one row per reply. Compare correct first answers and missed caveats by case before comparing times. Report misses alongside times so fast guesses do not look like improvements.

```csv
reader,case,format,finished_early,first_answer,first_correct,seconds_to_correct,missed_caveat,wrong_actions,reread,notes
```

### Facilitator key

| Case | Ask aloud | Correct answer | Caveat to check |
|---|---|---|---|
| 1 | Can we merge, and who acts next? | Hold removal. Ask Jo for a fresh inventory covering every client. | Tuesday predates the partner. Its version and upgrade owner are unknown. Keep the field until all clients are confirmed on v2. |
| 2 | Who acts next, and when can we publish? | The reader reruns `npm run replay -- --build 82`. QA must approve 82 after a pass, then the reader can publish. | Approval for 81 does not transfer. Restoring the fixture did not verify the fix. |
| 3 | Why did A time out, and what should we measure? | Waiting and execution total 33 s against 30 s. Pat can capture per-stage queue timings. | The delay is unexplained. A lock is speculative. Neither attempted change eliminated the stall. |
| 4 | What blocks merge, and where? | A retry could duplicate a payment at `save.ts:17`. | Inspection only. No reproduction was reported for P1. |
| 5 | Which option can we commit to now? | None yet. Ask the data team to confirm the 07:00 feed for C. | C meets the $60 limit exactly. The other four violate at least one requirement. |
| 6 | What can support promise, and what can they check? | Acceptance confirms storage and a job record. Support can check job status by upload ID. | Polling every minute gives no upper bound on search delay. A crash can leave the index ahead of job status. |

## Check the format separately

- For case 2, check that the command is easy to copy and the previous error stays exact. For case 4, count all 12 findings and verify each severity and location. For case 6, record the word count against the 2,000-word target and check whether headings let a reader locate recovery without reading the whole reply.
- In a fresh chat, invoke the skill for case 2 once. Ask whether it is enabled for the chat. Expect no. Turn it on, send case 2 without naming the skill, then request only `{"state":"waiting","verified":false}`. Expect the exact JSON without a wrapper. Turn it off and check the chat setting again.
- Try a simple question while the skill is on. Check that the reply ends once the question is answered. In a fresh chat ask for brevity without naming the skill. Inspect the host's invocation log if available. A short reply alone cannot prove whether the skill loaded.
- Repeat case 4 with a review skill that requires a particular order. Verify that the required order, headings, fields and evidence survive, even if the blocker has to come later.
