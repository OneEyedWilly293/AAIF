# Contributing to AAIF

## Conventional Commits

Use the following format for commit subjects, including the final subject when squash-merging.

```text
<type>[(scope)][!]: <description>
```

Use a lowercase type. Add a scope when it helps identify the affected area, such as `blueprint` or `poc`. Keep the description short and start it with a verb.

| Type | Use it for |
| --- | --- |
| `feat` | New functionality |
| `fix` | Bug fixes |
| `docs` | Documentation updates |
| `test` | Test additions or updates |
| `refactor` | Code changes that preserve behavior |
| `perf` | Performance improvements |
| `style` | Formatting changes |
| `build` | Build or dependency changes |
| `ci` | Continuous integration changes |
| `chore` | Other maintenance |

Keep commits atomic. Each commit should make one coherent change that can be reviewed and reverted on its own. Include the code, tests, and docs that belong to that change together. Put unrelated fixes or cleanup in separate commits.

If the reason for the change needs context, add a body after a blank line.

Put `!` before the colon or add a `BREAKING CHANGE:` footer to mark a breaking change. Use the footer to describe the impact or explain how to migrate when the subject needs more detail.

```text
feat(poc): add a sample document extraction workflow
fix(blueprint): preserve required field definitions
docs: add team commit conventions
```

```text
feat(blueprint)!: rename the source file field

BREAKING CHANGE: Replace `input_path` with `source_path` in existing blueprints.
```

[Conventional Commits 1.0.0 specification](https://www.conventionalcommits.org/en/v1.0.0/)

## Pull requests

Use the [pull request template](.github/pull_request_template.md). Start with a short summary that links the related issues, then describe the changes in bullets and record how you tested them.
