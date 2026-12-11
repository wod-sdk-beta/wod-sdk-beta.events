# development/

Repository-specific development guidance:

- [Frontend](frontend-guidelines.md): pnpm workspace, Vue app, verification, and host-copy commands.
- [Backend](backend-guidelines.md): .NET guidance.
- [Iterations](iteration-guide.md): planning and acceptance workflow.
- [Rules](rules.md): working rules for agents in this repo.
- [Repository](#repository): how the repo was created, its GitHub settings and its rollout state.

## Repository

- Created by the hub's `create-library` skill (phase 1), never by hand; `origin` comes from `gh repo clone`.
- GitHub settings, per wod-ws/conventions/development/repo/structure/domain-structure.md § Repository:
  - public in `wod-sdk-beta`;
  - issues, wiki, projects and discussions off;
  - workflow token read-only by default and unable to approve pull requests; a workflow raises permissions per job;
  - `main` under the `main-guard` ruleset (wod-ws/scripts/release/main-guard.json): no deletion, no force push,
    no review rule.
- Rollout state: from the hub root run `python3 -I scripts/release/library.py plan wod-sdk-beta.events --brand Events`.
  - It probes every phase (GitHub, scaffold, hub, registries, image, Wheelhouse, consumers) and prints the next
    commands; the `status` subcommand in place of `plan` prints the table only.
  - No probe sees the NuGet policy, Wheelhouse or secrets; once they are checked, add
    `--confirmed nuget-policy,wheelhouse,secrets`.
  - The procedure: wod-ws/.claude/skills/create-library/SKILL.md.
- Hand steps left per library, each the developer's:
  - nuget.org trusted-publishing policy for `publish-packages.yml`, packages `WoD.Sdk.Beta.Be.Events.*` → unblocks the
    mirror job only; both publishes use the workflow's `GITHUB_TOKEN` on GitHub Packages (the first fe-events version
    there creates the package), and restores read the org secret `WOD_PACKAGES_TOKEN`;
  - Wheelhouse product registration: import, server, sites → dev rollouts of the image;
  - third-party secret values, entered in Wheelhouse → the dev verify check;
  - public DNS for each public site → the public site; prod promotion stays the owner's.

Rules: wod-ws/conventions/development/
