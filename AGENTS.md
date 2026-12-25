# Working on n8n-nodes-gnani

This repository contains two programmatic n8n nodes. **Gnani AI** runs workflow actions for Prisma speech recognition, Timbre speech generation, Batch jobs and Evon chat. **Gnani Evon Chat Model** supplies Evon to an AI Agent or chain. Both use the `gnaniApi` credential.

## Before editing

Read [the workflow guide](.agents/workflow.md) and trace the affected operation from its picker fields to the outgoing request, result and tests. Follow the relevant guides below. Their code samples illustrate patterns. Use the actual Gnani model names, API contracts and n8n types for the implementation.

| Area | Project files | Guidance |
|---|---|---|
| Node definitions and controls | `nodes/Gnani/Gnani.node.ts`, `nodes/Gnani/fields.ts`, `nodes/Evon/GnaniEvonChatModel.node.ts` | [Nodes and categories](.agents/nodes.md), [properties](.agents/properties.md) |
| Action handlers | `nodes/Gnani/{speech,batch,chat}.ts`, `validation.ts`, `transport.ts` | [Programmatic nodes](.agents/nodes-programmatic.md), [API contract](docs/api-contract.md) |
| Evon | `nodes/Evon/EvonModel.ts`, `nodes/Gnani/{evon,completions,streamChat}.ts` | [Chat Completions](https://docs.gnani.ai/api/LLM/chat-completions), [agent example](examples/voice-agent.json) |
| Authentication | `credentials/GnaniApi.credentials.ts` | [Credentials](.agents/credentials.md) |
| New node versions or styles | Node descriptions, matching `.node.json` files and `package.json` | [Versioning](.agents/versioning.md), [declarative nodes](.agents/nodes-declarative.md) |

## Implementation checks

- Preserve existing node names, operation values, defaults, output fields and item pairing. If a change breaks saved workflows, follow the versioning guide. Keep the compiled paths in `package.json` aligned with both node classes and the credential. Use the host's `n8n-workflow` and `@n8n/ai-node-sdk` peers.
- Keep the picker, request mapping and validation in sync. Check the [Model APIs](https://docs.gnani.ai/api/introduction/introduction) for each model and transport. REST and Batch accept different settings. The voice picker and request validation share [voices.json](nodes/Gnani/voices.json).
- Keep binary speech on the main workflow path. The Evon sub-node supplies the language model. When changing tool support, test a tool-only reply, matching tool result IDs and fragmented streaming arguments. Preserve cancellation, finish reasons and token usage.
- Use the n8n credential for Gnani requests. Send only the required storage headers to signed URLs. Keep API keys, signed URLs and private recordings out of logs, fixtures, examples and commits.
- Keep Batch creation and start separate. Preserve failed file records, pagination and transcript link refresh. Check job state before retrying a write that may already have succeeded.

## Verification

Use the Node.js version in [CI](.github/workflows/ci.yml) and the committed lockfile. Prefer the repository's n8n CLI scripts. Use explicit TypeScript types and resolve lint and type errors.

```sh
npm ci
npm run lint
npm run typecheck
npm test
```

`npm test` builds the package and runs the offline contract tests in `tests/`. Add regression coverage for the affected path. Use `npm run dev` to inspect picker and workflow changes.

For packaging or registration changes, run `npm pack --dry-run`, `npm run scan` and `npm run test:package` after building. Set `N8N_BIN` to an isolated n8n executable if it is outside PATH. The package check verifies both nodes and the credential.

Live tests consume credits. Use the [opt-in instructions](README.md#development-and-verification) with an authorized test account and synthetic data. The live script covers speech and Batch. Verify Evon and agent behavior separately. Report which checks ran and distinguish simulated responses from a live workflow.

## Keep the documentation current

- Update [README.md](README.md) when the picker, defaults, supported models, workflow outputs, compatibility or limitations change. Keep the [examples](examples/) importable without credentials and check their field mappings.
- Record user-visible changes under **Unreleased** in [CHANGELOG.md](CHANGELOG.md). At release, move them under the version and date, align `package.json` and `package-lock.json`, and verify the [publish workflow](.github/workflows/publish.yml) uses the matching tag.
- Update [the API contract](docs/api-contract.md) when request fields, validation or provider behavior change. Record the version and date of live evidence. Track proposed realtime work in [the design notes](docs/realtime-design.md) until verified.
- Update this file when project structure, conventions or test commands change. For documentation changes, check links, examples, dates and version claims against the source and published package.

## n8n references

[Building community nodes](https://docs.n8n.io/integrations/community-nodes/building-community-nodes) · [Node development](https://docs.n8n.io/connect/create-nodes/overview) · [Reference](https://docs.n8n.io/connect/create-nodes/build-your-node/reference) · [UX guidelines](https://docs.n8n.io/connect/create-nodes/build-your-node/reference/ux-guidelines)
