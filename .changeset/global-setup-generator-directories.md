---
'@qraft/plugin': patch
---

Perform directory cleaning and creation globally across all plugins in `QraftCommand` before writing any generated files, using a two-pass clean-then-create strategy so later plugins with `clean: true` cannot erase outputs written by earlier plugins.
