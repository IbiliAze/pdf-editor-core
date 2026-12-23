# Runbooks
Hub: [docs/README.md](../README.md)

What to run and what you should see. Start a new one from [_template.md](_template.md).

Everybody can read these, so they name CI variables and never their values. The values, and what is about one particular server, are kept where only the project's members can read them ([ADR-0006](../adrs/0006-core-is-public-and-what-would-help-an-attacker-is-kept-elsewhere.md)).

| Runbook | Use it when |
|---|---|
| [local-development](local-development.md) | You set the repository up, or it does not start. |
| [staging](staging.md) | You want to try the image as the server will run it, or run a suite against it. |
| [release](release.md) | A version should reach people, or a pipeline says that a CI variable is missing. |
| [first-deploy](first-deploy.md) | 1.0 is live and cannot stay, and people have to go back to 0.x. Until 1.1.0. |
| [rollback](rollback.md) | A release is live and cannot stay. |
