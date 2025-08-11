# Commit Message Guidelines

## Format

Follow conventional commits: `<type>: <description>`

## Types

- `feat`: New feature
- `fix`: Bug fix
- `refactor`: Code change that neither fixes a bug nor adds a feature
- `test`: Adding or updating tests
- `docs`: Documentation only changes
- `style`: Code style changes (formatting, semicolons, etc.)
- `perf`: Performance improvements
- `chore`: Maintenance tasks (deps, config, etc.)
- `build`: Build system or external dependencies changes
- `ci`: CI/CD configuration changes
- `revert`: Revert a previous commit

## Best Practices

1. **Check commit history first**: Run `git log --oneline -10` to match project style
2. **Keep it concise**: One-line summary, max 72 characters
3. **Use imperative mood**: "add feature" not "added feature"
4. **Be specific**: "fix: resolve null pointer in user service" not "fix: bug fix"
5. **Reference issues**: Include issue numbers when applicable

## Examples

```
feat: add user profile image upload
fix: resolve JWT token validation error
refactor: improve account aggregate type safety
test: add unit tests for event store service
docs: update API documentation for auth endpoints
chore: upgrade dependencies to latest versions
```

## Pre-Commit Checklist

Before committing:
- [ ] Run tests: `pnpm api test`
- [ ] Run linting: `pnpm api lint` or `pnpm web lint`
- [ ] Verify build: `pnpm api build`
- [ ] Review changes: `git diff --staged`