# 07. Run a stock review against the funded OpenAI API project

**Parent:** [Agent memory spec #7](https://github.com/StevenChang21/Sea-Hackathon/issues/7)

**What to build:** Give the operator an explicit live-run command for a short, matched control/context review using the Python OpenAI Responses adapter in the integration checkout. The hackathon allowance reported by the participant is US$100. Confirm which API project holds the grant before spending it.

**Blocked by:** 02 — Learn a supplier MOQ and reuse it. The integration branch already contains the shared Responses adapter at commit `6640bf5`.

**Status:** Implemented. Both funded `gpt-5-mini` generations completed at `cdeacbf`. The context proposal passed validation. The control proposal cited a sales observation as a supplied Record and was rejected.

## Acceptance criteria

- [x] Document one opt-in command using a server-side `OPENAI_API_KEY` for the credited API project and an explicitly selected model available to that project. Keep offline replay and ordinary tests credential-free.
- [x] Run one short review per arm with the same model, prompt and visible-input contract. Show which model actually ran, a completed proposal and API-reported token usage for each arm. Exclude hidden simulator state and credentials from output.
- [x] Keep this credential check separate from a full scenario sweep. Record actual API usage separately from the seller's simulated profit in RM. Surface credential, model-access and quota failures to the operator.

Use the [OpenAI API quickstart](https://developers.openai.com/api/docs/quickstart) for project-key setup.

The [funded API receipts](../funded-api-receipts.json) record 1,160 control tokens and 1,353 context tokens. An earlier incomplete control generation used 1,939 tokens. An offline replay of the paid proposals verified RM40.00 simulated seller profit in each arm.

Integration commit `3959263` clarifies eligible evidence in the shared prompt and preserves both arms’ receipts when one proposal is rejected. Its regression uses the observed failure pattern. The final prompt was verified offline.
