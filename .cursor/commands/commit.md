# Commit Message Guidelines

## Format

**MUST use single-line commit messages only**

```
<type>: <description>
```

## Rules

1. **ONE LINE ONLY** - No multi-line commit messages
2. **No body text** - Everything must fit in the subject line
3. **Max 100 characters** - Keep it concise and clear
4. **Use conventional commit types**:
   - `feat:` New feature
   - `fix:` Bug fix
   - `refactor:` Code refactoring
   - `test:` Adding or updating tests
   - `docs:` Documentation changes
   - `chore:` Maintenance tasks
   - `style:` Code style changes (formatting, etc.)
   - `perf:` Performance improvements

## Examples

✅ **CORRECT:**
```
feat: add user authentication with JWT
fix: resolve memory leak in event store
refactor: simplify account aggregate logic
test: add unit tests for payment service
```

❌ **INCORRECT:**
```
feat: add user authentication

- Add JWT token validation
- Implement refresh token logic
- Add user session management
```

## Enforcement

This rule is **MANDATORY** for all commits in this repository. Claude AI and all contributors must follow this single-line format without exception.