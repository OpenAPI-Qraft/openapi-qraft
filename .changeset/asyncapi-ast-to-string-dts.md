---
'@qraft/asyncapi-typescript-plugin': patch
---

Replace the direct `astToString` re-export from `openapi-typescript/dist/lib/ts.js` with a typed wrapper function and exported `AstToStringOptions` interface so consumers with `skipLibCheck: false` no longer hit `TS7016` in `dist/asyncapi.d.ts`.
