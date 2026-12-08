# Theory mechanism coding browser

Browse current interaction and main-effect coding, before and after ML feedback.
Post-ML interaction pairs are deduplicated within each theory; both source references remain visible.
Discussion and mechanism filters apply to the displayed units, while retaining the complete theory text.

Refresh and validate data from the adjacent analysis project:

```bash
python3 refresh_data.py
node test_browser.cjs
python3 -m http.server 8000
```

`refresh_data.py --analysis PATH --main-post PATH` overrides source locations. The exporter requires complete, matching contributor/task samples and rejects conflicting snapshots. Coding judgments are copied without recoding.

GitHub Pages publishes `main` from the repository root:
https://kelichloe.github.io/pre-ml-moderation-coding-browser/
