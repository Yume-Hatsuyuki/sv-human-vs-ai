# CI / deployment

Use only [Pages](https://github.com/Yume-Hatsuyuki/sv-human-vs-ai/actions/workflows/pages.yml).
Pushes to main automatically run the entire test suite, browser regressions and then deploy. Pull requests to main run verification only. Manual runs should select main; the optional live_assets switch checks the real official sample images instead of deterministic PNG fixtures.

If Test client fails, fix the code or retry failed jobs for a transient failure. If Deploy Pages fails, click Re-run failed jobs in the newest Pages run; the successful test job does not need to be rerun. The publish job verifies the attempt-specific artifact is visible before requesting deployment. Never retry obsolete branch workflows to publish the current main.

Historical workflows may still appear in the Actions sidebar after their YAML is removed; their runs are retained. Completed feature/fix branches may be deleted after the PR is merged. Keep voice-resource-index and unmerged research/preview branches until their unique content is intentionally archived or integrated.
