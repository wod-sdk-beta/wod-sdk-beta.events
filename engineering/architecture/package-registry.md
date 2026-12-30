# wod-sdk-beta.events — Package registry

*Last updated: 2026-11-17*

> Every package this repo publishes, one version line per registry. Layer rules:
> wod-ws/conventions/development/repo/structure/domain-structure.md § Layers.

| Package | Layer | References | Heavy deps | Forms | Consumers |
|---|---|---|---|---|---|
| `WoD.Sdk.Beta.Be.Events.Abstractions` | contract | the kernel `WoD.Sdk.Beta.Be.Abstractions` only; no framework reference | none | all | products' Domain/Application projects; Ocharo Desk's backend |
| `WoD.Sdk.Beta.Be.Events.Module` | forms | Abstractions, core, Identity's contract (`WoD.Sdk.Beta.Be.Identity.Abstractions`, app notices for the Telegram digest channel, organization members for role recipients) | none | 1 | `service/Events.Api` |
| `WoD.Sdk.Beta.Be.Events.Client` | forms | Abstractions, core | none | 2, 3 | Ocharo Desk's backend (events-integration #25) |
| `WoD.Sdk.Beta.Be.Events.Testing` | test kit | Abstractions, `WoD.Sdk.Beta.Be.Testing` | xunit (via be Testing) | all | test projects |
| `@wod-sdk-beta/fe-events` | fe | peers `@wod-sdk-beta/fe` `>=0.0.n <0.1.0`, `lucide-vue-next`, `vue` | none | all | Ocharo Desk's web app, `apps/web` |
