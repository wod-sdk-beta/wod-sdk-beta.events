# WoD.Sdk.Beta.Be.Events.Abstractions

The Events contract: `IGreetingsBroker`, `GreetingModel`, `GreetingConstants`, `GreetingRouteConstants` and the
`GreetingErrors` catalogue. A product's Domain and Application projects reference this package only; its composition
root picks an implementation:

- `WoD.Sdk.Beta.Be.Events.Module` — Form 1, in process, over the product's own database.
- `WoD.Sdk.Beta.Be.Events.Client` — Forms 2 and 3, over the running Events service.

```bash
dotnet add package WoD.Sdk.Beta.Be.Events.Abstractions --prerelease
```
