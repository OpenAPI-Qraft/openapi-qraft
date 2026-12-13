---
'@openapi-qraft/react': patch
---

Remove the redundant `Callbacks extends ServiceMethods` overload from `qraftReactAPIClient`, which was completely covered by the `Callbacks extends PartialServiceMethods` overload.
