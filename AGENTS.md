# True-up development

Use test-driven development for every behavior change. First add a focused
test and run it to confirm it fails for the intended reason. Implement the
smallest fix, rerun the test, then refactor while keeping the suite green.
Keep regression tests for bugs found in review.

For backend changes run `npm test --prefix backend` and
`npm run typecheck --prefix backend`. Preserve the public contracts in
`docs/CONTRACTS.md`.
